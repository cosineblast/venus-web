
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
  };


//       Target Handle                    
//             │                           
//             │                           
// ┌───────────┤                  ┌──────┐ 
// │ implicit  o  ◄────────────── │nodeID│ 
// └───────────┘                  └──────┘ 
type EdgeFrom = {
  nodeID: string,
  targetHandle: string | null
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

      const handle = edge['targetHandle'] == undefined ? null : edge.targetHandle;

      (sources.get(target) ?? panic('edge not ID not in node list')).push({
        nodeID: src,
        targetHandle: handle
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

    let {nodeID}  = resultSources[0];

    return ok(this.dfs(nodeID));
  }
  
  // creates a InputTree out of a section of a graph, starting at 'root'.
  // assumes root is in the graph and is a command node
  private dfs(root: NodeId): InputTree {
    const node = this.nodeInfo.get(root) ?? panic('root not is not in graph!');

    return match(node)
      .returnType<InputTree>()
      .with({ type: 'command' }, (command): InputTree => {
        // for now, commands can only have one input, the pipe input
        const graphSources = this.sources.get(root);

        if (!graphSources) {
          panic('command node is in DFS but has no sources');
        }

        const inputSource = graphSources.filter(source => source.targetHandle == COMMAND_INPUT_HANDLE_ID);
        const input = inputSource.length == 0 ? null : this.dfs(inputSource[0].nodeID);

        const parameters =
          graphSources
          .filter(source => source.targetHandle != COMMAND_INPUT_HANDLE_ID)
          .map(source => [source.targetHandle, this.dfs(source.nodeID)] as [string, InputTree])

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
        let graphSources = this.sources.get(root);

        if (!graphSources) {
          panic('root node has no sources');
        }
        if (graphSources.length < 2) {
          panic('operator node has less than 2 sources');
        }
        if (graphSources.length > 2) {
          panic('operator node has more than 2 sources');
        }

        const [{nodeID: id1, targetHandle: handle1}, {nodeID: id2, targetHandle: handle2}] = graphSources;

        if (handle1 == null || handle2 == null) {
          panic('operator node has edge without handle');
        }

        // handles for operator are either 'A' or 'B'

        let leftId: NodeId;
        let rightId: NodeId;
        
        if (handle1 == 'A') {
          assert(handle2 == 'B', 'Inconsistent operator handles');

          leftId = id1;
          rightId = id2;
        } else {
          assert(handle2 == 'A', 'Inconsistent operator handles');
          assert(handle1 == 'B', 'Inconsistent operator handles');

          leftId = id2;
          rightId = id1;
        }

        return {
          type: 'operator',
          name: operator.name,
          left: this.dfs(leftId),
          right: this.dfs(rightId)
        }
      })
      .with({ type: 'list_data' }, (): InputTree => {

          let sources_ = this.sources.get(root);

          if (!sources_) { panic("no sources for node"); }

          const sources = sources_.map(({nodeID: node, targetHandle: handle}) => {
            if (handle === null) {
              panic("invalid null handle for data list node");
            }
            return [node, handle] as [NodeId, string];
          });

          sources.sort((l, r) => Number(l[1]) - Number(r[1]));

          const operands: InputTree[] = [];

          for (const source of sources) {
            operands.push(this.dfs(source[0]));
          }

          return {
            type: 'list_data',
            operands: operands
          };
      })
      .with({type: 'result'}, () => {
        panic('Unexpected result root command type')
      })
      .exhaustive()
  }
}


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

  panic('unknown ui node type');
}


// we use a special identifier to identify the input handle in command UI nodes
// considering we just use the name of the parameters as handle IDs, this
// shouldn't clash with a possible parameter name.
export const COMMAND_INPUT_HANDLE_ID = '$INPUT$';
