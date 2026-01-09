
<script lang="ts" module>


</script>

<script lang="ts">
  import { match, P } from 'ts-pattern';
  import LeftBar, { type Command as LeftBarCommand } from './ui/LeftBar.svelte';

  import ResultUINode from './ui/ResultUINode.svelte';

  import CommandUINode from './ui/CommandUINode.svelte';

  import DataUINode from './ui/DataUINode.svelte';

  import OperatorUINode from './ui/OperatorUINode.svelte';

  import ListDataUINode from './ui/ListDataUINode.svelte';

  import RunnerBar from './ui/RunnerBar.svelte'
  import { PaneGroup, Pane, PaneResizer } from 'paneforge';

  import { SvelteFlow, Background, type NodeTypes } from '@xyflow/svelte';

  import { InputGraph } from './lib/graph';

  import { InputTree, SyntaxTree } from './lib/syntax';

  import * as nushell from './lib/nushell';

  import '@xyflow/svelte/dist/style.css';
  import { err, ok, type Result } from './lib/util';

  import * as types from './ui/types';

  const nodeTypes: NodeTypes = {
    command: CommandUINode,
    result: ResultUINode,
    operator: OperatorUINode,
    data: DataUINode,
    listData: ListDataUINode
  };

  // MARK: Model
  let uiNodes: types.UINodeInfo[]  = $state.raw([
    { id: 'result',
      type: 'result',
      position: { x: 0, y: 100 },
      data: {},
      deletable: false
    },
  ]);

 
  let uiEdges = $state.raw([]);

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

        <Pane>
            <SvelteFlow
                bind:nodes={uiNodes}
                bind:edges={uiEdges}
                nodeTypes={nodeTypes}
                fitView>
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
