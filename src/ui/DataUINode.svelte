
<script lang="ts">
  import { Handle, Position, type Node, type NodeProps, useSvelteFlow } from '@xyflow/svelte';
  import * as nushell from '../lib/nushell';

  import * as types from './types';
  type Data = types.DataUINode.Data;

  let { id, data, selected }: NodeProps<Node<Data>> = $props();

  let { updateNodeData } = useSvelteFlow();
</script>

<div class="data-node">
  
  {#if selected}

    <!-- why not use input here?
      it's because its content doesn't grow with its input -->
    <!-- TODO: make this accessible -->

    <span bind:innerText={() => {
        return data.text
      }, (text) => {
        updateNodeData(id, { text })
      }} contenteditable
      role="textbox"
      aria-multiline="false"
    > </span>

  {:else}
    <span> {data.text.trim() == '' ? '...' : data.text} </span>


  {/if}

  <info-section>
      <div> {data.literalType} </div>

      {#await nushell.literalIsOk(data.text, data.literalType)}
        <check-loading>...</check-loading>
      {:then isOk } 
        {#if !isOk}
          <error-warning> !!! </error-warning>
        {/if}
      {/await}
  </info-section>

</div>

<Handle type="source" position={Position.Bottom} />

<style>

  .data-node > span {
    padding-left: 4px;
    padding-right: 4px;
    min-width: 40px;
    text-align: center;
  }

  .data-node > span[contenteditable] {
    border-bottom: 1px solid gray;
  }

  .data-node {
    border: 1px solid black;
    border-radius: 5px;
    padding-left: 5px;
    padding-right: 5px;
    padding-top: 5px;
    padding-bottom: 5px;
    display: flex;
    flex-direction: column;
    align-items:center;
    background-color: white;
  }

  info-section {
    display: flex;
    font-size: 0.5em;
    width: 100%;
    justify-content: center;

    position: relative;
  }

  info-section > error-warning {
    position: absolute;
    right: 3px;
    color: red;
  }

  info-section > check-loading {
    position: absolute;
    right: 3px;
  }

</style>
