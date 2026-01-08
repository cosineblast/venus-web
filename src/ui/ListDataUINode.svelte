
<script lang="ts">
  import { Handle, Position, type NodeProps, useUpdateNodeInternals } from '@xyflow/svelte';

  const updateNodeInternals = useUpdateNodeInternals();

  let { id }: NodeProps = $props();

  let parameterCountText = $state('0');

  let parameterCount = $state(0);

  let percentageStep = $derived(100 / (1 + parameterCount));

  let showingOptions = $state(false);

  function onOpenOptionsClick() {
    showingOptions = true;
  }

  function onCloseOptionsClick() {
    showingOptions = false;
  }

  function onParamCountChange(value: number) {
    // TODO: fix issue caused when you decrease the number of handles
    parameterCount = value;
    updateNodeInternals(id);
  }

  function buildLabel(): string {
    let result = ['[ '];

    for (let i = 0; i < parameterCount-1; i++) {
      result.push('_, ');
    }

    if (parameterCount > 0) {
      result.push('_');
    }

    result.push(' ]');

    return result.join('');
  }

</script>

<div class="command-node">
    {buildLabel()}

    {#if !showingOptions}
    <button class="command-corner" onclick={onOpenOptionsClick}>
      ...
    </button>
    {:else}

    <options-container>
      <options-inner>
        <horizontal-section>
          <button onclick={onCloseOptionsClick} class="close-button">X</button>
          <span>Argument count</span>
       </horizontal-section>

       <input-section>
         <input type="text"
           bind:value={
             () => parameterCountText,
             (value) => {
               parameterCountText = value;

               const limit = 20;

               let parsedValue: number | null = null;
               
               if (typeof value == 'string' && value.match(/^\d+$/)) {
                 parsedValue = Number(value);
               } else if (typeof value == 'number') {
                 parsedValue = Number(value);
               }

               if (parsedValue != null && parsedValue <= limit && parsedValue >= 0) {
                 onParamCountChange(parsedValue);
               }
             }
           }/>

         <minor-note>
           (max 20)
         </minor-note>
       </input-section>
      </options-inner>
    </options-container>


    {/if}
</div>

{#each {length: parameterCount} as _, i (i)}
<Handle type="target" id={`${i}`} position={Position.Top} style="left: {(i + 1) * percentageStep}%" />
{/each}

<Handle type="source" position={Position.Bottom} />

<style>

  .command-node {
    border: 1px solid black;
    border-radius: 3px;
    padding-left: 20px;
    padding-right: 20px;
    padding-top: 5px;
    padding-bottom: 5px;
    position: relative;
    background-color: white;
  }

  button.command-corner {
    display: none;
    bottom: 0;
    right: 5px;
    position: absolute;
    font-size: 0.8em;
  }

  options-container {
    position: absolute;
    z-index: 200;
    padding: 2px;
    right: 15px;
    bottom: 12px;
  }

  
  div.command-node:hover button.command-corner {
    display: block;
  }

  options-inner {
    position: absolute;
    font-size: 0.5em;
    border: 1px solid black;
    background-color: white;
    z-index: 200;
    padding: 2px;
    white-space: nowrap;
  }

  horizontal-section {
    display: flex;
    border-bottom: 0.5px solid gray;
    margin-bottom: 2px;
  }

  horizontal-section *:last-child {
    flex-grow: 1;
    text-align: center;
  }

  button.close-button {
    color: black;
  }

  input {
    width: 100%;
    min-width: 75px;
  }


  input-section {
    display: flex;
    flex-direction: column;
  }

  input-section > minor-note {
    font-size: 0.95em;
    text-align: center;
  }
  


</style>
