<script>
  import { plan } from '../state.svelte.js'

  /** @type {{ date: string }} */
  const { date } = $props()
</script>

<label>Evening of <input type="date" bind:value={() => date, (value) => (plan.date = value)} /></label>

<style>
  label {
    display: grid;
  }
  input {
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 9px 12px;
  }
</style>
