<script>
  import { fromBackup } from '../core/backup.js'
  import { forecastToAsk, restoredForecast } from '../core/settings.js'

  /** @typedef {import('../core/settings.js').Settings} Settings */

  /**
   * @type {{
   *   canExport: boolean,
   *   exported: string | null,
   *   device: import('../core/settings.js').ForecastChoice,
   *   keyed?: boolean,
   *   onexport: () => void,
   *   onrestore: (settings: Settings, exported: string) => void,
   * }}
   *
   * `device` is which forecasts this device uses already, and `keyed` whether it has an Astrospheric
   * key, which is in no backup.
   */
  const { canExport, exported, device, keyed = false, onexport, onrestore } = $props()

  /** A file that has been read and waits for a yes. @type {{ name: string, settings: Settings, exported: string } | null} */
  let waiting = $state(null)
  /** Whether to turn on the file's forecast. Agreeing on one device doesn't agree on another (D-49). */
  let agreed = $state(false)
  let status = $state('')
  let error = $state('')

  const day = (/** @type {string} */ when) => new Date(when).toLocaleDateString('en-US', { dateStyle: 'medium' })

  const highest = (/** @type {import('../core/settings.js').Mask} */ { points }) =>
    Math.round(Math.max(...points.map((p) => p.alt)))

  const names = (/** @type {{ name: string }[]} */ items) => items.map(({ name }) => name).join(', ') || 'none'

  /** @param {Event} event */
  async function choose(event) {
    const input = /** @type {HTMLInputElement} */ (event.target)
    const file = input.files?.[0]
    if (!file) return
    // Cleared now, so choosing the same file again is noticed.
    input.value = ''
    waiting = null
    agreed = false
    status = ''
    error = ''
    const result = fromBackup(await file.text().catch(() => ''))
    if (result.error === null) waiting = { name: file.name, settings: result.settings, exported: result.exported }
    else error = `Couldn’t restore ${file.name}. ${result.error} Nothing was changed.`
  }

  const asked = $derived.by(() => waiting && forecastToAsk(waiting.settings, device))

  function replace() {
    if (!waiting) return
    const { settings, exported } = waiting
    onrestore(restoredForecast(settings, device, agreed), exported)
    waiting = null
    status = 'Settings restored.'
  }
</script>

<section>
  <h2>Backup</h2>
  <p>
    One file backs up your settings or moves them to another device. It holds your site location and tree lines, so
    keep it somewhere private.
  </p>
  <p class="muted">
    {#if exported}
      Last backup: {day(exported)}
    {:else if canExport}
      Never backed up
    {:else}
      Nothing to export yet. Set your site, import a mask or add your gear first.
    {/if}
  </p>
  <div class="actions">
    <button type="button" class="button" disabled={!canExport} onclick={onexport}>Export settings</button>
    <label class="button">
      Restore from a file
      <input type="file" accept=".json,application/json" onchange={choose} />
    </label>
  </div>

  {#if waiting}
    <div class="ask" role="group" aria-labelledby="restore-question">
      <p id="restore-question">
        <strong>Replace the settings on this device?</strong>
      </p>
      <p>{waiting.name}, exported {day(waiting.exported)}, holds:</p>
      <ul>
        <li>
          {waiting.settings.site ? `Site: ${waiting.settings.site.name}` : 'No site'}
        </li>
        {#each waiting.settings.horizons as mask (mask.id)}
          <li>
            Tree line: {mask.name}, highest trees {highest(mask)}°{waiting.settings.horizons.length > 1 &&
            mask.id === waiting.settings.horizonId
              ? ' (in use)'
              : ''}
          </li>
        {:else}
          <li>No tree line</li>
        {/each}
        <li>Scopes: {names(waiting.settings.rigs)}</li>
        <li>Filters: {names(waiting.settings.filters)}</li>
        {#if waiting.settings.cloudForecast || device.cloudForecast}
          <li>
            Cloud and temperature forecast: {waiting.settings.cloudForecast ? 'on' : 'off'}{waiting.settings.seeingForecast
              ? ', with seeing'
              : ''}
          </li>
        {/if}
      </ul>
      <p>Any tree line, scope or filter saved on this device but not in the file is removed.</p>
      {#if asked}
        <label class="agree">
          <input type="checkbox" bind:checked={agreed} />
          <span>
            {#if asked === 'seeing'}
              Show the seeing forecast on this device too. It sends your position, rounded to about 10 km, to Canada’s
              weather service.
            {:else}
              Use a cloud and temperature forecast on this device too. It sends your position, rounded to about 10 km, to
              {#if asked === 'both'}
                two public weather services: Open-Meteo, and Canada’s weather service for seeing. Open-Meteo can keep its
                logs for up to 90 days.
              {:else}
                Open-Meteo, a public weather service. It can keep its logs for up to 90 days.
              {/if}
              {#if keyed}
                Your Astrospheric key is saved on this device, so Astrospheric gets that position and the key too.
              {/if}
            {/if}
          </span>
        </label>
      {/if}
      <div class="actions">
        <button type="button" class="button" onclick={replace}>Replace my settings</button>
        <button type="button" class="button" onclick={() => (waiting = null)}>Cancel</button>
      </div>
    </div>
  {/if}

  <p role="status">{status}</p>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
</section>

<style>
  .agree {
    display: flex;
    gap: 8px;
    margin-bottom: 12px;
    cursor: pointer;
  }
  .agree input {
    flex: none;
    width: 22px;
    height: 22px;
    margin: 1px 0 0;
    accent-color: var(--accent);
  }
</style>
