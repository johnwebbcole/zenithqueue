<script>
  import { parseProgress } from '../core/progress.js'
  import { TARGETS } from '../data/targets.js'

  /** @typedef {import('../core/progress.js').Imported} Imported */

  /** @type {{ imported: Imported | null, onimport: (imported: Imported) => void }} */
  const { imported, onimport } = $props()

  let status = $state('')
  let error = $state('')

  const made = (/** @type {string} */ when) =>
    new Date(when).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })

  /** @param {Event} event */
  async function choose(event) {
    const input = /** @type {HTMLInputElement} */ (event.target)
    const file = input.files?.[0]
    if (!file) return
    // Cleared now, so choosing the same file again is noticed.
    input.value = ''
    status = ''
    error = ''
    const result = parseProgress(await file.text().catch(() => ''))
    if (result.error !== null) {
      error = `Couldn’t import ${file.name}. ${result.error} Nothing was changed.`
      return
    }
    try {
      onimport(result.progress)
    } catch {
      error = `Couldn’t save the hours on this device. Nothing was changed.`
      return
    }
    const count = TARGETS.filter(({ id }) => id in result.progress.targets).length
    status = `Updated ${count} ${count === 1 ? 'target' : 'targets'}. The file was made ${made(result.progress.made)}.`
  }
</script>

<section>
  <h2>Collected hours</h2>
  <p>
    Import the file that <code>npm run progress</code> makes from your images on a Mac. It replaces the hours imported
    before.
  </p>
  <p class="muted">
    {imported ? `Hours from a file made ${made(imported.made)}.` : 'No hours imported yet.'}
  </p>
  <label class="button">
    Import hours
    <input type="file" accept=".json,application/json" onchange={choose} />
  </label>
  <p role="status">{status}</p>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
</section>
