<script>
  import { flushSync, untrack } from 'svelte'
  import { fillFromDevice, firstWrongField, isBlankSite, parseSite, siteFields, toggleSign } from '../core/site.js'

  /** @typedef {import('../core/sky.js').Site} Site */

  /** @type {{ site: Site | null, onsave: (site: Site) => void }} */
  const { site, onsave } = $props()

  const deviceTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone

  /** @type {{ key: 'lat' | 'lon' | 'elevM', label: string, hint: string }[]} */
  const numbers = [
    { key: 'lat', label: 'Latitude', hint: 'Degrees. South is negative.' },
    { key: 'lon', label: 'Longitude', hint: 'Degrees. West is negative.' },
    { key: 'elevM', label: 'Elevation', hint: 'Meters above sea level.' },
  ]

  let fields = $state(untrack(() => siteFields(site, deviceTz())))
  /** @type {import('../core/site.js').SiteErrors} */
  let errors = $state({})
  let status = $state('')
  let failure = $state('')

  /** What brought the person here, said above the first field until a site is saved. */
  let why = $state('')
  /** @type {HTMLParagraphElement | undefined} */
  let note = $state()
  /** @type {HTMLFormElement | undefined} */
  let form = $state()

  /**
   * Saves what is typed if every field is right. Otherwise brings the form into view and focuses the first
   * wrong field, or the first field of an empty form. Call it from a tap, or a phone won't open its keyboard.
   * @param {string} reason what the site is wanted for
   * @returns {boolean} true when the site was saved, so the caller can carry on
   */
  export function lead(reason) {
    const blank = isBlankSite(fields)
    if (!blank && commit()) return true
    why = reason
    flushSync()
    const key = (!blank && firstWrongField(errors)) || 'name'
    const input = /** @type {HTMLInputElement | null | undefined} */ (form?.querySelector(`#site-${key}`))
    input?.focus({ preventScroll: true })
    // What matters goes to the top of the screen, because the keyboard covers the bottom.
    const top = key === 'name' ? note : input?.closest('.field')
    top?.scrollIntoView({ block: 'start' })
    return false
  }

  // The saved site can change after the form appears, so follow it.
  $effect.pre(() => {
    if (site) why = ''
    const next = siteFields(site, deviceTz())
    fields = next
    errors = {}
  })

  /** @returns {boolean} true when the site was saved */
  function commit() {
    const result = parseSite(fields)
    errors = result.errors ?? {}
    failure = ''
    status = result.site ? 'Site saved.' : ''
    if (result.site) onsave(result.site)
    return !!result.site
  }

  /** @param {SubmitEvent} event */
  function save(event) {
    // A plain submit would put the location in the address bar.
    event.preventDefault()
    commit()
  }

  function useDevice() {
    failure = ''
    if (!navigator.geolocation) {
      failure = 'This browser can’t report a location. Type it in instead.'
      return
    }
    status = 'Finding your location…'
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        fields = fillFromDevice(fields, coords, deviceTz())
        errors = {}
        status = 'Location filled in. Choose Save to keep it.'
      },
      (error) => {
        status = ''
        failure =
          error.code === error.PERMISSION_DENIED
            ? 'Location permission was refused. Type it in, or allow location for this site and try again.'
            : 'Couldn’t get your location. Try again, or type it in.'
      },
      { enableHighAccuracy: true, timeout: 20_000 },
    )
  }
</script>

{#if site}
  <p>
    Saved: {site.name}
    <span class="muted">latitude {site.lat}°, longitude {site.lon}°, {site.elevM} m, {site.tz}</span>
  </p>
{:else}
  <p>Enter where you observe from. It is saved on this device.</p>
{/if}

<form class="entry" novalidate bind:this={form} onsubmit={save}>
  {#if why && !site}<p class="lead" id="site-lead" bind:this={note}>{why}</p>{/if}
  <div class="field">
    <label for="site-name">Name</label>
    <input
      id="site-name"
      autocomplete="off"
      bind:value={fields.name}
      aria-invalid={errors.name ? true : undefined}
      aria-describedby={[why && !site && 'site-lead', errors.name && 'site-name-error'].filter(Boolean).join(' ') ||
        undefined}
    />
    {#if errors.name}<p class="error" id="site-name-error" role="alert">{errors.name}</p>{/if}
  </div>

  {#each numbers as { key, label, hint } (key)}
    <div class="field">
      <label for="site-{key}">{label}</label>
      <div class="signed">
        <input
          id="site-{key}"
          inputmode="decimal"
          autocomplete="off"
          bind:value={fields[key]}
          aria-invalid={errors[key] ? true : undefined}
          aria-describedby="site-{key}-hint{errors[key] ? ` site-${key}-error` : ''}"
        />
        <!-- The iPhone's decimal keypad has no minus key. Cancelling mousedown keeps the keypad open. -->
        <button
          type="button"
          aria-label="Change the sign of {label.toLowerCase()}"
          onmousedown={(event) => event.preventDefault()}
          onclick={() => (fields[key] = toggleSign(fields[key]))}>±</button
        >
      </div>
      <small class="muted" id="site-{key}-hint">{hint}</small>
      {#if errors[key]}<p class="error" id="site-{key}-error" role="alert">{errors[key]}</p>{/if}
    </div>
  {/each}

  <div class="field">
    <label for="site-tz">Time zone</label>
    <input
      id="site-tz"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      bind:value={fields.tz}
      aria-invalid={errors.tz ? true : undefined}
      aria-describedby={errors.tz ? 'site-tz-error' : undefined}
    />
    {#if errors.tz}<p class="error" id="site-tz-error" role="alert">{errors.tz}</p>{/if}
  </div>

  <div class="actions">
    <button type="submit" class="button">Save</button>
    <button type="button" class="button" onclick={useDevice}>Use this device’s location</button>
  </div>
  <p role="status">{status}</p>
  {#if failure}<p class="error" role="alert">{failure}</p>{/if}
</form>

<style>
  .lead,
  .field {
    scroll-margin-top: max(8px, env(safe-area-inset-top));
  }
</style>
