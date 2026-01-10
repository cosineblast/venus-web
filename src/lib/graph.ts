
import { type InputTree } from './syntax';
import * as nushell from './nushell';
import { match } from 'ts-pattern';
import * as types from '../ui/types';

import { panic, type Result, ok, err, assert } from './util';

import { type Edge } from '@xyflow/svelte';

type NodeId = string;

type InputNode =
  {
    type: 'command',
    name: string,
    switches: string[]
  } |
  {
    type: 'data',
    text: string,
    literalType: nushell.AtomicLiteralType,
  } |
  {
    type: 'list_data',
  } |
  {
    type: 'operator',
    name: nushell.Operator,
  } |
  {
    type: 'result'
  } |
  {
    type: 'closure'
  };


//        targetHandle     sourceHandle                
//             │                  │                    
//             │                  │                    
// ┌───────────┤                  ├────────┐           
// │    ...    o ◄────────────────o nodeID │           
// └───────────┘                  └────────┘           

type EdgeFrom = {
  nodeID: string,
  targetHandle: string | null,
  sourceHandle: string | null,
};

//  this type represents the directed graph of the nodes and edges drawn
//  by the user.
export class InputGraph {
  private constructor(
    private nodeInfo: Map<NodeId, InputNode>,
    private sources: Map<NodeId, EdgeFrom[]>
  ) { }

  // TODO: add input validation
  static inputGraphFromUIGraph(uiNodes: types.UINodeInfo[], uiEdges: Edge[]): InputGraph {
    
    const nodeInfo: Map<NodeId, InputNode> = new Map();

    const sources: Map<NodeId, EdgeFrom[]> = new Map();

    for (let uiNode of uiNodes) {
      const node = inputNodeFromUINode(uiNode);

      nodeInfo.set(uiNode.id, node);
      sources.set(uiNode.id, []);
    }

    for (let edge of uiEdges) {
      let src = edge.source;
      let target = edge.target;

      const targetHandle = edge['targetHandle'] == undefined ? null : edge.targetHandle;
      const sourceHandle = edge['sourceHandle'] == undefined ? null : edge.sourceHandle;

      (sources.get(target) ?? panic('edge not ID not in node list')).push({
        nodeID: src,
        targetHandle,
        sourceHandle
      });
    }
    
    return new InputGraph(nodeInfo,  sources);
  }

  toInputTree(): Result<InputTree, string> {
    let resultSources = this.sources.get('result') ?? panic('result node not in graph');

    if (resultSources.length == 0) {
      return err('no node is linked to the result node');
    }

    if (resultSources.length > 1) {
      return err('too many nodes linked to result node');
    }

    return ok(this.dfs(resultSources[0]));
  }
  
  // creates a InputTree out of a section of a graph, starting at the node
  // in evidence by the given edge part.
  private dfs(edge: EdgeFrom): InputTree {
    const {nodeID} = edge;
    
    const node = this.nodeInfo.get(edge.nodeID) ?? panic('root not is not in graph!');

    return match(node)
      .returnType<InputTree>()
      .with({ type: 'command' }, (command): InputTree => {
        // for now, commands can only have one input, the pipe input
        const graphSources = this.sources.get(nodeID);

        if (!graphSources) {
          panic('command node is in DFS but has no sources');
        }

        const inputSource = graphSources.filter(source => source.targetHandle == COMMAND_INPUT_HANDLE_ID);
        const input = inputSource.length == 0 ? null : this.dfs(inputSource[0]);

        const parameters =
          graphSources
          .filter(source => source.targetHandle != COMMAND_INPUT_HANDLE_ID)
          .map(source => [source.targetHandle, this.dfs(source)] as [string, InputTree])

        const switches = command.switches;

        return {
          type: 'command',
          name: command.name,
          input,
          parameters,
          switches
        }
      })
      .with({ type: 'data' }, data => ({
        type: 'data',
        text: data.text,
        literalType: data.literalType
      })
      )
      .with({type: 'operator'}, operator => {
        // TODO: refactor this
        // TODO: return error in case of invalid operator
        let graphSources = this.sources.get(nodeID);

        if (!graphSources) {
          panic('root node has no sources');
        }
        if (graphSources.length < 2) {
          panic('operator node has less than 2 sources');
        }
        if (graphSources.length > 2) {
          panic('operator node has more than 2 sources');
        }

        const [edge1, edge2] = graphSources;

        if (edge1.targetHandle == null || edge2.targetHandle == null) {
          panic('operator node has edge without handle');
        }

        // handles IDs for operator node are either 'A' or 'B'

        let left: EdgeFrom;
        let right: EdgeFrom;
        
        if (edge1.targetHandle == 'A') {
          assert(edge2.targetHandle == 'B', 'Inconsistent operator handles');

          left = edge1;
          right = edge2;
        } else {
          assert(edge2.targetHandle == 'A', 'Inconsistent operator handles');
          assert(edge1.targetHandle == 'B', 'Inconsistent operator handles');

          left = edge2;
          right = edge1;
        }

        return {
          type: 'operator',
          name: operator.name,
          left: this.dfs(left),
          right: this.dfs(right)
        }
      })
      .with({ type: 'list_data' }, (): InputTree => {

          let sources_ = this.sources.get(nodeID);

          if (!sources_) { panic("no sources for node"); }

          const sources = sources_.map((edge) => {
            if (edge.targetHandle === null) {
              panic("invalid null handle for data list node");
            }
            return edge;
          });

          sources.sort((l, r) => Number(l.targetHandle) - Number(r.targetHandle));

          const operands: InputTree[] = [];

          for (const source of sources) {
            operands.push(this.dfs(source));
          }

          return {
            type: 'list_data',
            operands: operands
          };
      })
      .with({type: 'closure'}, (): InputTree => {

        const {sourceHandle} = edge;

        // TODO: move these to constants
        if (sourceHandle == null || sourceHandle != 'arg' && sourceHandle != 'outer_result') {
          return panic('invalid closure source handle');
        }

        const nodeName = nodeID.replaceAll('-', '_');

        if (sourceHandle == 'arg') {
          return {
            type: 'closure_arg',
            name: nodeName
           }
        }

        assert(sourceHandle == 'outer_result', 'invalid closure source handle');

        const intoThisNode = this.sources.get(nodeID) ?? panic('node not found in sources');

        if (intoThisNode.length != 1) {
          panic('closure does not have exactly one result connection');
        }

        const [resultEdge] = intoThisNode;

        return {
          type: 'closure',
          name: nodeName,
          body: this.dfs(resultEdge)
        };
      })
      .with({type: 'result'}, () => {
        panic('Unexpected result root command type')
      })
      .exhaustive()
  }
}

// TODO: validate that data doesn't flow out of closures
// TODO: validate no cycles

// TODO: move match branches to separate functions


// Extracts the info of a UI (xyflow as of written) into a InputNode.
// throws if the data is invalid.
//
function inputNodeFromUINode(uiNode: types.UINodeInfo): InputNode  {
  if (uiNode.id == 'result' || uiNode.type == 'result') {
    return { type: 'result' }
  }

  if (uiNode.type == 'command') {
    return {
      type: 'command',
      name: uiNode.data.label,
      switches: [...uiNode.data.enabledSwitches]
    }
  }

  if (uiNode.type == 'data') {
    return {
      type: 'data',
      literalType: uiNode.data.literalType,
      text:uiNode.data.text
    }
  }

  if (uiNode.type == 'operator') {
    return {
      type: 'operator',
      name: uiNode.data.name
    }
  }

  if (uiNode.type == 'listData') {
    return {
      type: 'list_data',
    }
  }

  if (uiNode.type == 'closure') {
    return {
      type: 'closure',
    }
  }

  panic('unknown ui node type');
}


// we use a special identifier to identify the input handle in command UI nodes
// considering we just use the name of the parameters as handle IDs, this
// shouldn't clash with a possible parameter name.
export const COMMAND_INPUT_HANDLE_ID = '$INPUT$';
