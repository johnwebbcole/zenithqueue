<script>
  import { GEAR_FILE_NAME, fromGearFile, toGearFile } from '../core/gearFile.js'
  import { exampleGear, hasGear } from '../core/settings.js'
  import { saveFile } from '../platform/saveFile.js'

  /** @typedef {import('../core/settings.js').Gear} Gear */

  /**
   * Load every scope and filter from a file or the example, and save them to a file. This is not a
   * backup, so it records none.
   * @type {{ gear: Gear, onload: (gear: Gear) => void }}
   */
  const { gear, onload } = $props()

  const any = $derived(hasGear(gear))

  /** Gear that waits for a yes, since it would replace some. @type {{ from: string, gear: Gear } | null} */
  let waiting = $state.raw(null)
  let status = $state('')
  let error = $state('')

  const names = (/** @type {{ name: string }[]} */ items) => items.map(({ name }) => name).join(', ') || 'none'

  function clear() {
    waiting = null
    status = ''
    error = ''
  }

  /**
   * @param {Gear} found
   * @param {string} from
   */
  function load(found, from) {
    onload(found)
    clear()
    status = `Loaded ${from}. Scopes: ${names(found.rigs)}. Filters: ${names(found.filters)}.`
  }

  /**
   * @param {Gear} found
   * @param {string} from
   */
  function offer(found, from) {
    clear()
    if (any) waiting = { from, gear: found }
    else load(found, from)
  }

  /** @param {Event} event */
  async function choose(event) {
    const input = /** @type {HTMLInputElement} */ (event.target)
    const file = input.files?.[0]
    if (!file) return
    // Cleared now, so choosing the same file again is noticed.
    input.value = ''
    clear()
    const read = fromGearFile(await file.text().catch(() => ''))
    if (read.error === null) offer(read.gear, file.name)
    else error = `Couldn’t load ${file.name}. ${read.error} Nothing was changed.`
  }

  async function save() {
    clear()
    const file = new File([toGearFile(gear)], GEAR_FILE_NAME, { type: 'application/json' })
    if (await saveFile(file)) status = `Saved ${file.name}`
  }
</script>

<div class="actions">
  <label class="button">
    Load gear from a file
    <input type="file" accept=".json,application/json" onchange={choose} />
  </label>
  {#if any}
    <button type="button" class="button" onclick={save}>Save gear to a file</button>
  {/if}
  <button type="button" class="button" onclick={() => offer(exampleGear(), 'the example gear')}>Load example gear</button>
</div>

{#if waiting}
  <div class="ask" role="group" aria-labelledby="gear-question">
    <p id="gear-question"><strong>Replace all your scopes and filters?</strong></p>
    <p>They are replaced by those from {waiting.from}:</p>
    <ul>
      <li>Scopes: {names(waiting.gear.rigs)}</li>
      <li>Filters: {names(waiting.gear.filters)}</li>
    </ul>
    <p>Your site, tree lines, goals and camera angles stay.</p>
    <div class="actions">
      <button type="button" class="button" onclick={() => waiting && load(waiting.gear, waiting.from)}>
        Replace my gear
      </button>
      <button type="button" class="button" onclick={() => (waiting = null)}>Cancel</button>
    </div>
  </div>
{/if}

<p role="status">{status}</p>
{#if error}<p class="error" role="alert">{error}</p>{/if}

<style>
  .button {
    min-height: 44px;
  }
</style>
