<script>
  import { maskInUse } from '../core/settings.js'
  import { settings } from '../state.svelte.js'

  /** @type {{ coming: string, showMask?: boolean }} */
  let { coming, showMask = false } = $props()

  const mask = $derived(maskInUse(settings))
</script>

<p>{coming}</p>
<p class="muted">Not built yet.</p>
{#if !mask}
  <p><a href="#setup">Import your horizon mask</a> to get ready.</p>
{:else if showMask}
  <p>Tree line: <a href="#setup">{mask.name}</a></p>
{/if}
