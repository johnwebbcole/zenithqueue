<script>
  import { maskInUse } from '../core/settings.js'
  import { settings } from '../state.svelte.js'

  /** @type {{ coming: string }} */
  let { coming } = $props()
</script>

<p>{coming}</p>
<p class="muted">Not built yet.</p>
{#if !maskInUse(settings)}
  <p><a href="#setup">Import your horizon mask</a> to get ready.</p>
{/if}
