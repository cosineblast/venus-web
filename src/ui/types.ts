
import * as nushell from '../lib/nushell';
import { type Node } from '@xyflow/svelte';

export namespace CommandUINode {
  export type Data = {
    hasInput: boolean,
    label: string,
    parameters: Parameter[],
    selectedOptionalParameters: Set<string>,
    enabledSwitches: Set<string>
  };

  export type Parameter = {
      name: string,
      required: boolean,
      isSwitch: boolean
  };
}

export namespace ResultUINode {
  export type Data = {}  
}

export namespace DataUINode {
  export type Data = {
    text: string,
    literalType: nushell.AtomicLiteralType
  }  
}

export namespace OperatorUINode {
  export type Data = {
    name: nushell.Operator,
  }  
}

export namespace ListDataUINode {
  export type Data = {};
}

export namespace ClosureUINode {
  export type Data = {
    isDragTarget: boolean
  };
}


export type UINodeInfo =
  Node<CommandUINode.Data, 'command'> |
  Node<ResultUINode.Data, 'result'> |
  Node<OperatorUINode.Data, 'operator'> |
  Node<DataUINode.Data, 'data'> |
  Node<ListDataUINode.Data, 'listData'> | 
  Node<ClosureUINode.Data, 'closure'>;

