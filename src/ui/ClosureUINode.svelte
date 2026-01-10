

<script lang="ts">

import * as types from './types';
import { type NodeProps, NodeResizer, type Node, Handle, Position } from "@xyflow/svelte";

let { data, selected }: NodeProps<Node<types.ClosureUINode.Data>> = $props();

</script>

<NodeResizer
  minWidth={100}
  minHeight={100}
  isVisible={selected}
  color="rgb(65, 255,, 0)"
/>

<!-- why is the argument node positioned as bottom and moved up through style,
     instead of simply being positioned as bottom?

     it's because the position also affects the direction in which the edges are connect,
     so we position them as bottom because we want the edges to go downward from this handle. -->

<Handle type="source" id="arg" position={Position.Bottom} style="top: 20px; background-color: blue" />

<Handle type="target" id="inner_result" position={Position.Top} style="top: calc(100% - 20px); background-color: blue"/>

<Handle type="source" id="outer_result" position={Position.Bottom} />

<div class="closure-root {data.isDragTarget ? 'drag_target' : ''}">

</div>

<style>

  div.closure-root {
    height: 100%;
    width: 200px;
    height: 200px;
  }

  :global(.svelte-flow .svelte-flow__node):has(> .closure-root) {
    background-color: rgb(0, 0, 255, 0.05);
    border: 1px dashed gray;
  }

  :global(.svelte-flow .svelte-flow__node):has(> .drag_target) {
    color: red;
    border: 2px dashed blue;
  }

  


</style>
