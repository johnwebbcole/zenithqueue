<script>
  import { exportSettings } from '../backup.svelte.js'
  import BackupSection from '../components/BackupSection.svelte'
  import FilterList from '../components/FilterList.svelte'
  import HorizonChart from '../components/HorizonChart.svelte'
  import ImportHours from '../components/ImportHours.svelte'
  import MeasuredTimes from '../components/MeasuredTimes.svelte'
  import MaskList from '../components/MaskList.svelte'
  import ScopeList from '../components/ScopeList.svelte'
  import SiteForm from '../components/SiteForm.svelte'
  import { hasSettings } from '../core/backup.js'
  import { filterUses, rigUses } from '../core/gearUses.js'
  import { horizonFromMask, parseHzn } from '../core/horizon.js'
  import {
    addMask,
    findMask,
    guessesOf,
    maskInUse,
    movedFilter,
    withExampleGear,
    withFilter,
    withRig,
    withoutFilter,
    withoutRig,
    removeMask,
    renameMask,
    replaceMask,
    unusedName,
  } from '../core/settings.js'
  import { offline } from '../offline.svelte.js'
  import { targets } from '../previews.svelte.js'
  import {
    backup,
    collected,
    gear,
    importProgress,
    measured,
    nights,
    restoreSettings,
    setGear,
    setGuess,
    settings,
  } from '../state.svelte.js'

  let error = $state('')
  /** An imported mask whose name is taken, until the person says what to do. @type {{ name: string, points: import('../core/horizon.js').HorizonPoint[] } | null} */
  let clash = $state(null)

  const mask = $derived(maskInUse(settings))
  const highest = $derived(mask?.points.reduce((a, b) => (b.alt > a.alt ? b : a), { az: 0, alt: 0 }))

  /** @param {import('../core/settings.js').Settings} next */
  const change = (next) => Object.assign(settings, next)

  function replaceExisting() {
    if (!clash) return
    const { name, points } = clash
    // Looked up now, because the list may have changed since the file was read.
    const existing = findMask(settings, name)
    change(existing ? replaceMask(settings, existing.id, points) : addMask(settings, name, points))
    clash = null
  }

  function keepBoth() {
    if (!clash) return
    change(addMask(settings, unusedName(settings, clash.name), clash.points))
    clash = null
  }

  const { rigs, filters } = $derived(gear())
  const ownGear = $derived(!!settings.rigs || !!settings.filters)
  let restoring = $state(false)

  /** @param {(current: import('../core/settings.js').Settings) => import('../core/settings.js').Settings} change */
  const changeGear = (change) => setGear(change($state.snapshot(settings)))

  /**
   * @param {File} file
   * @returns {Promise<ImageData>}
   */
  async function readPixels(file) {
    const bitmap = await createImageBitmap(file)
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
    if (!context) throw new Error('This browser can’t read the image')
    context.drawImage(bitmap, 0, 0)
    return context.getImageData(0, 0, bitmap.width, bitmap.height)
  }

  /**
   * @param {Event} event
   * @returns {Promise<void>}
   */
  async function importMask(event) {
    const input = /** @type {HTMLInputElement} */ (event.target)
    const file = input.files?.[0]
    if (!file) return
    error = ''
    clash = null
    try {
      const isImage = file.name.toLowerCase().endsWith('.png')
      const points = isImage ? horizonFromMask(await readPixels(file)) : parseHzn(await file.text())
      const name = file.name.replace(/\.[^.]+$/, '').trim() || 'Tree line'
      if (findMask(settings, name)) clash = { name, points }
      else change(addMask(settings, name, points))
    } catch (cause) {
      error = `Couldn’t import ${file.name}. ${cause instanceof Error ? cause.message : ''}`
    }
    input.value = ''
  }
</script>

{#if offline.ready}<p class="muted" role="status">Ready to use offline</p>{/if}

<section>
  <h2>Site</h2>
  <SiteForm site={settings.site} onsave={(site) => (settings.site = site)} />
</section>

<section>
  <h2>{settings.horizons.length > 1 ? 'Tree lines' : 'Tree line'}</h2>
  {#if mask}
    <MaskList
      masks={settings.horizons}
      chosenId={settings.horizonId}
      onchoose={(id) => (settings.horizonId = id)}
      onrename={(id, name) => change(renameMask(settings, id, name))}
      onremove={(id) => change(removeMask(settings, id))}
    />
    <HorizonChart points={mask.points} />
    {#if highest}
      <p class="muted">Highest trees: {Math.round(highest.alt)}° at {Math.round(highest.az)}°</p>
    {/if}
  {:else}
    <p>Import the .hzn file or PNG mask you shared from Observer Pro.</p>
  {/if}
  <label class="button">
    Import mask
    <input type="file" accept=".hzn,.png,.txt" onchange={importMask} />
  </label>
  <p class="muted">Reads Observer Pro files. Observer Pro’s maker didn’t make or endorse ZenithQueue.</p>
  {#if clash}
    <div class="ask" role="group" aria-labelledby="clash-question">
      <p id="clash-question">A mask named <strong>{clash.name}</strong> is already saved.</p>
      <div class="actions">
        <button type="button" class="button" onclick={replaceExisting}>Replace it</button>
        <button type="button" class="button" onclick={keepBoth}>Keep both</button>
        <button type="button" class="button" onclick={() => (clash = null)}>Cancel</button>
      </div>
    </div>
  {/if}
  {#if error}<p role="alert" class="error">{error}</p>{/if}
</section>

<section>
  <h2>Scopes</h2>
  <ScopeList
    {rigs}
    uses={(id) => rigUses(settings, nights.choices, id)}
    onsave={(spec, id) => changeGear((current) => withRig(current, spec, id))}
    onremove={(id) => changeGear((current) => withoutRig(current, id))}
  />
</section>

<section>
  <h2>Filter wheel</h2>
  <p class="muted">Every scope uses this wheel, in slot order. Between filters that suit a target equally, the first wins.</p>
  <FilterList
    {filters}
    uses={(id) => filterUses({ id, filters, targets: targets(), imported: collected.imported })}
    onsave={(spec, id) => changeGear((current) => withFilter(current, spec, id))}
    onremove={(id) => changeGear((current) => withoutFilter(current, id))}
    onmove={(id, by) => changeGear((current) => movedFilter(current, id, by))}
  />
  <p class="muted">
    Preview pictures were made for the example gear. A scope or filter of your own borrows one that fits, or shows an
    empty frame.
  </p>
  {#if restoring}
    <div class="ask" role="group" aria-labelledby="example-question">
      <p id="example-question"><strong>Restore the example gear?</strong></p>
      <p>Your scopes and filters are replaced by the two example scopes and five example filters.</p>
      <div class="actions">
        <button
          type="button"
          class="button"
          onclick={() => {
            changeGear(withExampleGear)
            restoring = false
          }}>Restore</button
        >
        <button type="button" class="button" onclick={() => (restoring = false)}>Cancel</button>
      </div>
    </div>
  {:else if ownGear}
    <button type="button" class="button" onclick={() => (restoring = true)}>Restore example gear</button>
  {/if}
</section>

<ImportHours imported={collected.imported} onimport={importProgress} />

<MeasuredTimes
  measured={measured()}
  imported={!!collected.imported}
  guesses={guessesOf(settings)}
  refocusGuess={rigs.map(({ refocusMin }) => refocusMin)}
  onguess={setGuess}
/>

<BackupSection
  canExport={hasSettings(settings)}
  exported={backup.record?.exported ?? null}
  onexport={exportSettings}
  onrestore={restoreSettings}
/>

<p><a href="#credits">Credits and licenses</a></p>
