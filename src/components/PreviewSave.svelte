<script>
  import { missingFiles, sizeText } from '../core/pack.js'

  /**
   * Saving the pictures for use with no signal. Nothing shows where there are none to save.
   * @type {{
   *   offered: import('../core/pack.js').Pack | null,
   *   saved: import('../core/pack.js').Pack | null,
   *   sizes: ReadonlyMap<string, number>,
   *   status: 'idle' | 'saving' | 'failed',
   *   failure: import('../core/saveFailure.js').Failure,
   *   onsave: () => void,
   * }}
   *
   * `offered` is the server's pack, `saved` this device's, and `sizes` the images already here.
   * `failure` is what stopped the save, when `status` is failed.
   */
  const { offered, saved, sizes, status, failure, onsave } = $props()

  const FAILED = {
    connection: 'The download stopped. What arrived is kept. Check the connection, then try again.',
    full: 'There is no more room on this device for the pictures. What arrived is kept. Free some space, then try again.',
    refused:
      'This browser wouldn’t store the pictures. A private window can do that: use an ordinary window, or add the app to your home screen. Pictures still show while you have a connection.',
  }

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
        <p class="error">{FAILED[failure]}</p>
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
