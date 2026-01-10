

<script lang="ts">

import * as types from './types';
import { type NodeProps, NodeResizer, type Node } from "@xyflow/svelte";

let { data, selected }: NodeProps<Node<types.ClosureUINode.Data>> = $props();

</script>

<NodeResizer
  minWidth={100}
  minHeight={30}
  isVisible={selected}
  color="rgb(65, 255,, 0)"
/>

<div class="root {data.isDragTarget ? 'drag_target' : ''}">

</div>

<style>

  div.root {
    height: 100%;
    width: 200px;
    height: 200px;
  }


  :global(.svelte-flow .svelte-flow__node.parent) {
    background-color: rgba(0, 255, 0, 0.2);
    color: red;

  }

  :global(.svelte-flow .svelte-flow__node.parent):has(.drag_target) {
    background-color: rgba(0, 255, 0, 0.2);
    color: red;
    border: 1px dashed blue;
  }

  


</style>
