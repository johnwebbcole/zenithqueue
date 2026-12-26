<script>
  import { settings } from '../state.svelte.js'

  /** @type {{ coming: string }} */
  let { coming } = $props()
</script>

<p>{coming}</p>
<p class="muted">Not built yet.</p>
{#if !settings.horizon}
  <p><a href="#setup">Import your horizon mask</a> to get ready.</p>
{/if}
