

<script lang="ts">
    import type { Result } from "../lib/util";

  type Props = {
    onRunClick: () => void;
    output: Result<string, string>,
    code: string
  };

  let selectedDisplay: 'output' | 'code' = $state('output');

  let { onRunClick, output, code }: Props = $props();

</script>

<div class="code">

  <header>
    <button onclick={onRunClick}> Run </button>

    <right-part>
      <div>
        <input id="output_input" type="radio" name="display_option" value="output" bind:group={selectedDisplay} /> 

        <label for="output_input">Output</label>
      </div>

      <div>
        <input id="code_input" type="radio" name="display_option" value="code" bind:group={selectedDisplay}/> 

        <label for="code_input">Code</label>
      </div>
      
    </right-part>
  </header>

  <div class="code-result pt-mono-regular">

      {#if selectedDisplay == 'output'}
          {#if output.type == 'ok'}
              {output.value}
          {:else}
            <span class="error"> {output.message} </span>
          {/if}
      {:else if selectedDisplay == 'code'}
        {code}
      {/if}

  </div>
</div>

<style>


.code {
  padding: 5px;
  background-color: #282C34;
  color: white;
  font-size: 1.2em;

  display: flex;
  flex-direction: column;

  height: 100%;
  position: relative;
}

header {
  display: flex;
  border-bottom: 1px solid white;
  margin-bottom: 2px;
  padding-bottom: 5px;
}

header button {
  border-right: 2px solid aquamarine;
  border-left: 2px solid aquamarine;
  padding: 5px;
  border-radius: 2px;
}

.code-result {
  overflow: auto;
  white-space: pre-wrap;
}

header right-part {
  margin-left: auto;
  display: flex;
  gap: 20px;
}

.error {
  color: #BE5046;
  font-weight: bold;
}

</style>
