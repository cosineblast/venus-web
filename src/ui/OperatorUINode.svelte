
<script lang="ts">
  import { Handle, Position, type NodeProps, type Node } from '@xyflow/svelte';

  import * as types from './types';
  type Data = types.OperatorUINode.Data;

  let { data }: NodeProps<Node<Data>> = $props();
</script>

<div class="operator-node">
  { data.name }
</div>

<Handle type="target" position={Position.Top} id="A" style="left: 20%" />
<Handle type="target" position={Position.Top} id="B" style="left: 80%" />

<Handle type="source" position={Position.Bottom} />

<style>

  .operator-node {
    border: 1px solid black;
    border-radius: 3px;
    padding-left: 20px;
    padding-right: 20px;
    padding-top: 5px;
    padding-bottom: 5px;
    background-color: white;
  }

</style>
