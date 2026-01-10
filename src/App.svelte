
<script lang="ts">
  import { match, P } from 'ts-pattern';
  import LeftBar, { type Command as LeftBarCommand } from './ui/LeftBar.svelte';

  import ResultUINode from './ui/ResultUINode.svelte';
  import CommandUINode from './ui/CommandUINode.svelte';
  import DataUINode from './ui/DataUINode.svelte';
  import OperatorUINode from './ui/OperatorUINode.svelte';
  import ListDataUINode from './ui/ListDataUINode.svelte';
  import ClosureUINode from './ui/ClosureUINode.svelte';

  import RunnerBar from './ui/RunnerBar.svelte'
  import { PaneGroup, Pane, PaneResizer } from 'paneforge';

  import { SvelteFlow, Background, type NodeTypes, type Edge, useSvelteFlow, type Node, type Rect } from '@xyflow/svelte';

  import { InputGraph } from './lib/graph';

  import { InputTree, SyntaxTree } from './lib/syntax';

  import * as nushell from './lib/nushell';

  import '@xyflow/svelte/dist/style.css';
  import { assert, err, ok, type Result } from './lib/util';

  import * as types from './ui/types';
  import { type UINodeInfo } from './ui/types';
  import { Subject, throttleTime } from 'rxjs';

  const nodeTypes: NodeTypes = {
    command: CommandUINode,
    result: ResultUINode,
    operator: OperatorUINode,
    data: DataUINode,
    listData: ListDataUINode,
    closure: ClosureUINode
  };

  // MARK: Model
  let uiNodes = $state.raw<types.UINodeInfo[]>([
    { id: 'result',
      type: 'result',
      position: { x: 0, y: 100 },
      data: {},
      deletable: false
    },

    {
      id: 'aaa',
      type: 'closure',
      position: { x: 0, y: 0 },
      data: {
        isDragTarget: false
      },
    },

    {
      id: 'bbb',
      type: 'data',
      position: { x: 0, y: 0 },
      data: {
        text: '123',
        literalType: 'int'
      },
      parentId: 'aaa'
    }
  ]);

 
  let uiEdges: Edge[] = $state.raw([]);

  let runnerText: Result<string, string> = $state(ok(':v'));
  let runnerCode: string = $state('":v"');

  let searchBarValue: string = $state('');

  let baseCommands: null | nushell.CommandList = $state(null);

  let leftBarCommands: null | LeftBarCommand[] = $derived.by(() => {
    if (baseCommands == null) {
      return null
    } else {
      return baseCommands.filter(command => nushell.Command.matchesFilter(command, searchBarValue)).map(command => ({

        name: command.name,
        category: command.category
      }))
    }
  });

  let leftBarCategory: 'commands' | 'data' | 'operators' = $state('commands');


  // MARK: Initialization

  async function init() {
    let commands = await nushell.getNushellCommands();

    baseCommands = commands;
  }

  init().then();

  // MARK: Update

  async function run() {
    const graph = InputGraph.inputGraphFromUIGraph(uiNodes, uiEdges);
    const commandTree = graph.toInputTree();

    match(commandTree)
      .with({type: 'error'}, async (error) => {
        runnerCode = '';
        runnerText = err(error.message);
      })
      .with(P._, async ({value: tree}) => {
        const syntaxTree = InputTree.toSyntaxTree(tree);
        const source = SyntaxTree.toNushellSource(syntaxTree);

        console.log({ graph });
        console.log({ commandTree });
        console.log({ syntaxTree });
        console.log({ source });

        runnerCode = source;
        runnerText = ok('Running...');

        const result = await nushell.executeNushell(source);

        if (result.type == 'ok') {
          runnerText = ok(result.value);
        } else {
          runnerText = err(result.message);
          return;
        }

        console.log({ result: result.value});

        const pretty = await nushell.nushellPrettify(result.value);

        if (pretty.type == 'ok') {
          runnerText = ok(pretty.value);
        } else {
          runnerText = err(
          `Error: Failed to prettify returned value.\nReturned value:${JSON.stringify(result.value)}\n${pretty.message}`
          );
        }
      });
  }

  function onCategoryClick(category: 'commands' | 'data' | 'operators') {
    leftBarCategory = category;
  }

  function onCommandItemClick(index: number) {
    
    if (leftBarCommands == null || baseCommands == null) {
      return;
    }

    const commandName = leftBarCommands[index].name;

    let baseCommand = baseCommands.filter(command => command.name == commandName)[0];

    const data: types.CommandUINode.Data =  {
          label: baseCommand.name,
          hasInput: nushell.Command.hasInput(baseCommand),
          parameters: baseCommand.params.map(param => ({
            name: param.name,
            required: param.required,
            isSwitch: param.type == 'switch'
          })),
          selectedOptionalParameters: new Set(),
          enabledSwitches: new Set()
    };

    uiNodes = [...uiNodes, 
      { id: self.crypto.randomUUID(),
        position: { x: 0, y: 0 }, // TODO: find center of viewport
        data: data,
        type: 'command',
        deletable: true
      }
    ];

  }

  function onDataOptionClick(name: nushell.AtomicLiteralType | 'list', placeholder: string) {

    if (name == 'list') {
      uiNodes = [...uiNodes, 
        { id: self.crypto.randomUUID(),
          type: 'listData',
          position: { x: 0, y: 0 },
          data: {},
          deletable: true
        }
      ];
    } else {
      uiNodes = [...uiNodes, 
        { id: self.crypto.randomUUID(),
          type: 'data',
          position: { x: 0, y: 0 },
          data: {
            text: placeholder,
            literalType: name,
          },
          deletable: true
        }
      ];
    }
  }

  function onOperatorOptionClick(name: nushell.Operator) {
      uiNodes = [...uiNodes, 
        { id: self.crypto.randomUUID(),
          type: 'operator',
          position: { x: 0, y: 0 },
          data: { name },
          deletable: true
        }
      ];
  }

  const { getIntersectingNodes, getNodesBounds } = useSvelteFlow();

  function removeParentClosure(nodes: UINodeInfo[], targetNode: UINodeInfo): UINodeInfo[] {
      if (targetNode.parentId) {
        return nodes.map(node => {
          if (node.id != targetNode.id) {
            return node;
          }

          let parent_ = nodes.filter(node => node.id == targetNode.parentId);
          assert(parent_.length == 1, 'Node does not have exactly one existing closure parent');
          const parent = parent_[0];

          return {
            ...targetNode,

            // so, why do we subtract the parent position to get our new position?
            // when a node has a parentNode, xyflow interprets the child node's coordinates as being
            // relative to their parent's origin, not to the origin of the screen.
            // so when converting coordinates from one parent to another, we have to conver their coordinates
            position: {
              x: parent.position.x + targetNode.position.x,
              y: parent.position.y + targetNode.position.y
             },
            parentId: undefined
          }
        })
      } else {
        return nodes;
      }
    }

    function addToParentClosure(nodes: UINodeInfo[], targetNode: UINodeInfo, closure: Node): UINodeInfo[]  {
        return nodes.map(node => {
          if (node.id != targetNode.id) {
            return node;
          }

          let parents = nodes.filter(node => node.id == targetNode.parentId);
          const parent = parents.length > 0 ? parents[0] : null;

          const newPosition = parent == null ? {
            x: targetNode.position.x - closure.position.x,
            y: targetNode.position.y - closure.position.y
          } : {
            x: (targetNode.position.x + parent.position.x) - closure.position.x,
            y: (targetNode.position.y + parent.position.y) - closure.position.y
          };

          return {
            ...targetNode,

            position: newPosition,
            parentId: closure.id
          };
        });
    }

  function contains(parentID: string, childID: string): boolean {
    const rectEquals = (left: Rect, right: Rect): boolean =>
      left.x == right.x && left.y == right.y && left.width == right.width && left.height == right.height;

    return rectEquals(getNodesBounds([childID, parentID]), getNodesBounds([parentID]));
  }

  function updateNodeParent(nodes: UINodeInfo[], targetNode: UINodeInfo): UINodeInfo[] {
    if (targetNode.type == 'result') {
      return nodes;
    }

    const intersectingClosures = getIntersectingNodes(targetNode)
      .filter(node => node.type == 'closure')
      .filter(node => contains(node.id, targetNode.id));

    if (intersectingClosures.length == 0) {
      return removeParentClosure(nodes, targetNode);
    }

    return addToParentClosure(nodes, targetNode, intersectingClosures[0]);
  }

  function removeClosureDragFlags(nodes: UINodeInfo[]): UINodeInfo[] {

    return nodes.map(node =>  {
      if (node.type != 'closure') {
        return node;
      }

      return {
        ...node,
        data: {
          isDragTarget: false
        }
      }
    });
  }

  function onNodeDragRelease(targetNode: types.UINodeInfo | null) {
    if (targetNode == null ) {
      return;
    }

    uiNodes = removeClosureDragFlags(updateNodeParent(uiNodes, targetNode));
  }

  function onNodeDrag(targetNode: types.UINodeInfo | null) {
    if (targetNode == null || targetNode.type == 'result') {
      return;
    }

    const intersectingClosureIDs = new Set(getIntersectingNodes(targetNode)
      .filter(node => node.type == 'closure')
      .filter(node => contains(node.id, targetNode.id))
      .map(node => node.id)
    );

    uiNodes = uiNodes.map(node => {
      if (node.type != 'closure') {
        return node;
      }

      return {
        ...node,
        type: 'closure',
        data: {
          isDragTarget: intersectingClosureIDs.has(node.id)
        }
      };
    })
  }

  const nodeDragEvents = new Subject<types.UINodeInfo | null>();

  nodeDragEvents
    .pipe(throttleTime(50))
    .subscribe(onNodeDrag);
  
</script>

<main>

  <PaneGroup direction="horizontal">
    <Pane defaultSize={25}>
      <LeftBar
        commands={leftBarCommands}
        category={leftBarCategory}
        onCategoryClick={onCategoryClick}
        onDataOptionClick={onDataOptionClick}
        onCommandClick={onCommandItemClick}
        onOperatorOptionClick={onOperatorOptionClick}
        bind:searchValue={searchBarValue}
         />
    </Pane>

    <PaneResizer style="border: 3px solid gray;" />

    <Pane>
      <PaneGroup direction="vertical">

        <!--  TODO: Add highlight to closure when being dragged over -->

        <Pane>
            <SvelteFlow
                bind:nodes={uiNodes}
                bind:edges={uiEdges}
                nodeTypes={nodeTypes}
                fitView
                onnodedragstop={it => onNodeDragRelease(it.targetNode)}
                onnodedrag={it => nodeDragEvents.next(it.targetNode)}
              >
              <Background />
            </SvelteFlow>
        </Pane>

        <PaneResizer style="border: 3px solid gray;" />

        <Pane defaultSize={10}>
          <RunnerBar
             output={runnerText}
             code={runnerCode}
             onRunClick={run} />
        </Pane>

      </PaneGroup>
    </Pane>
  </PaneGroup>

</main>



<style>
  main  {
    height: 100vh;
    display: flex;
  }
</style>
