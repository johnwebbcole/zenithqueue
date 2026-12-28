<script>
  import { missingFiles, sizeText } from '../core/pack.js'

  /**
   * Saving the pictures for use with no signal. Nothing shows where there are none to save.
   * @type {{
   *   offered: import('../core/pack.js').Pack | null,
   *   saved: import('../core/pack.js').Pack | null,
   *   sizes: ReadonlyMap<string, number>,
   *   status: 'idle' | 'saving' | 'failed',
   *   onsave: () => void,
   * }}
   *
   * `offered` is the server's pack, `saved` this device's, and `sizes` the images already here.
   */
  const { offered, saved, sizes, status, onsave } = $props()

  const pack = $derived(offered ?? saved)
  const total = $derived(pack ? Object.keys(pack.images).length : 0)
  const missing = $derived(pack ? missingFiles(pack, sizes) : [])
  /** ' (15 MB)', or nothing when the server didn't say how big the images are. */
  const size = $derived(
    missing.every(([, bytes]) => bytes !== undefined)
      ? ` (${sizeText(missing.reduce((sum, [, bytes = 0]) => sum + bytes, 0))})`
      : '',
  )
</script>

{#if pack && total}
  <div class="save" aria-live="polite">
    {#if status === 'saving'}
      <p>Saving previews: {total - missing.length} of {total}</p>
      <progress max={total} value={total - missing.length} aria-label="Previews saved"></progress>
    {:else if !missing.length}
      <p class="muted">Saved: the previews work offline.</p>
    {:else}
      {#if status === 'failed'}
        <p class="error">The download stopped. What arrived is kept. Check the connection and the free space, then try again.</p>
      {/if}
      <button class="button" type="button" onclick={onsave}>
        {status === 'failed' ? 'Try again' : 'Save pictures for use without a connection'}{size}
      </button>
    {/if}
  </div>
{/if}

<style>
  .save {
    margin-top: 12px;
  }
  p {
    margin: 0 0 8px;
  }
  button {
    min-height: 44px;
  }
  progress {
    width: 100%;
    max-width: 360px;
    accent-color: var(--accent);
  }
</style>
