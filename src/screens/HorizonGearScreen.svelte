<script>
  import { flushSync, tick } from 'svelte'
  import { exportSettings } from '../backup.svelte.js'
  import BackupSection from '../components/BackupSection.svelte'
  import FilterList from '../components/FilterList.svelte'
  import HorizonChart from '../components/HorizonChart.svelte'
  import HorizonEditor from '../components/HorizonEditor.svelte'
  import HorizonTrace from '../components/HorizonTrace.svelte'
  import ImportHours from '../components/ImportHours.svelte'
  import KeptData from '../components/KeptData.svelte'
  import MeasuredTimes from '../components/MeasuredTimes.svelte'
  import MaskList from '../components/MaskList.svelte'
  import SaveMask from '../components/SaveMask.svelte'
  import ScopeList from '../components/ScopeList.svelte'
  import SiteForm from '../components/SiteForm.svelte'
  import TraceRecording from '../components/TraceRecording.svelte'
  import { hasSettings } from '../core/backup.js'
  import { filterUses, rigUses } from '../core/gearUses.js'
  import { chooseHorizonFiles, horizonFromMask, openHorizon, parseHorizon } from '../core/horizon.js'
  import {
    addMask,
    checkedMask,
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
  import { describeChecked, describeTraced, traceBlocker, whyNoLaterCheck } from '../core/traceSession.js'
  import { askToKeepData, keeping, lookKept } from '../keeping.svelte.js'
  import { offline } from '../offline.svelte.js'
  import { traceSupport } from '../platform/motion.js'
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
  $effect(() => {
    lookKept()
  })
  /** What the last file imported was read as. */
  let read = $state('')
  /** An imported mask whose name is taken, until the person says what to do. @type {{ name: string, points: import('../core/horizon.js').HorizonPoint[] } | null} */
  let clash = $state(null)

  const mask = $derived(maskInUse(settings))
  const highest = $derived(mask?.points.reduce((a, b) => (b.alt > a.alt ? b : a), { az: 0, alt: 0 }))

  /** @param {import('../core/settings.js').Settings} next */
  const change = (next) => Object.assign(settings, next)

  /**
   * The tree line being edited, as it was when editing began. A null id is one not saved yet.
   * @type {{ id: string | null, name: string, points: import('../core/horizon.js').HorizonPoint[] } | null}
   */
  let editing = $state.raw(null)

  /** @param {{ id: string | null, name: string, points: import('../core/horizon.js').HorizonPoint[] }} line */
  function edit(line) {
    editing = line
    read = ''
    error = ''
    clash = null
  }

  /** @param {import('../core/horizon.js').HorizonPoint[] | null} points  null when nothing was changed */
  function saveEdit(points) {
    if (editing && points) {
      const { id, name } = editing
      // The mask can have gone, if a backup was restored meanwhile.
      change(
        settings.horizons.some((each) => each.id === id)
          ? replaceMask(settings, /** @type {string} */ (id), points)
          : addMask(settings, unusedName(settings, name), points),
      )
    }
    editing = null
  }

  function replaceExisting() {
    if (!clash) return
    const { name, points } = clash
    // Looked up now, because the list may have changed since the file was read.
    const existing = findMask(settings, name)
    // An imported line is taken as true (Q-9), whatever the mask held before.
    change(existing ? checkedMask(settings, existing.id, points) : addMask(settings, name, points))
    clash = null
  }

  function keepBoth() {
    if (!clash) return
    change(addMask(settings, unusedName(settings, clash.name), clash.points))
    clash = null
  }

  const support = traceSupport()
  /** @type {SiteForm | undefined} */
  let siteForm = $state()
  /** @type {HTMLParagraphElement | undefined} */
  let blockerLine = $state()
  /** The button has been tapped on a device that can't trace. */
  let refused = $state(false)
  const blocker = $derived(traceBlocker({ site: settings.site, support }))
  let tracing = $state(false)

  function trace() {
    // A site typed in but not saved is saved here, and the tap carries on.
    if (
      blocker?.kind === 'site' &&
      !siteForm?.lead(
        'Tracing needs your site, to correct the compass. Save it, then choose Trace with this phone. ' +
          'Or restore a backup from another device, under Backup below, to bring its site and tree lines over.',
      )
    )
      return
    if (blocker) {
      refused = true
      flushSync()
      blockerLine?.scrollIntoView({ block: 'nearest' })
      return
    }
    tracing = true
    read = ''
    error = ''
    clash = null
  }

  /** The recording of the last trace, until it is saved or dropped. @type {import('../platform/recordTrace.js').Recorded | null} */
  let recorded = $state.raw(null)

  /** @param {import('../core/traceSession.js').Traced} traced */
  function saveTrace(traced) {
    change(addMask(settings, unusedName(settings, 'Traced tree line'), traced.points, traced))
    read = describeTraced(traced)
    tracing = false
  }

  /** The mask whose north is being checked, as it was when **Check north** was tapped. @type {{ id: string, points: import('../core/horizon.js').HorizonPoint[] } | null} */
  let checking = $state.raw(null)
  /** Why **Check north** did nothing, for the mask it was tapped on. @type {{ mask: import('../core/settings.js').Mask, reason: string } | null} */
  let unchecked = $state.raw(null)
  /** @type {HTMLParagraphElement | undefined} */
  let uncheckedLine = $state()

  function checkNorth() {
    if (!mask) return
    const reasonForSite = 'Checking north needs your site. Save it, then choose Check north.'
    if (blocker?.kind === 'site' && !siteForm?.lead(reasonForSite)) return
    const site = $state.snapshot(settings.site)
    const reason = blocker?.reason ?? (site ? whyNoLaterCheck(site, new Date(), mask.points) : '')
    unchecked = reason ? { mask, reason } : null
    read = ''
    if (reason) {
      flushSync()
      uncheckedLine?.scrollIntoView({ block: 'nearest' })
      return
    }
    checking = $state.snapshot(mask)
    error = ''
    clash = null
  }

  /** @type {HTMLParagraphElement | undefined} */
  let readLine = $state()

  /** @param {import('../core/traceSession.js').Traced} checked */
  async function saveCheck({ points, shift, checkedOn = '' }) {
    if (checking && shift) {
      change(checkedMask(settings, checking.id, points))
      read = describeChecked(shift, checkedOn)
    }
    checking = null
    await tick()
    readLine?.scrollIntoView({ block: 'nearest' })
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

  const READ_AS = {
    'Observer Pro': 'Read as an Observer Pro horizon',
    'N.I.N.A.': 'Read as a N.I.N.A. horizon',
    Stellarium: 'Read as a Stellarium horizon',
    pairs: 'Read as direction and altitude pairs, as Stellarium, N.I.N.A. and Telescopius write them',
  }

  /**
   * @param {Event} event
   * @returns {Promise<void>}
   */
  async function importMask(event) {
    const input = /** @type {HTMLInputElement} */ (event.target)
    const files = Array.from(input.files ?? [])
    if (!files.length) return
    error = ''
    read = ''
    clash = null
    // Named in the message if the choice itself is wrong.
    let fileName = files.map((file) => file.name).join(' and ')
    try {
      const { horizon, settings: ini } = chooseHorizonFiles(files)
      fileName = horizon.name
      const isImage = fileName.toLowerCase().endsWith('.png')
      const { points, as } = isImage
        ? { points: horizonFromMask(await readPixels(horizon)), as: 'Read as an Observer Pro PNG mask' }
        : await readText(horizon, ini)
      const name = fileName.replace(/\.[^.]+$/, '').trim() || 'Tree line'
      if (findMask(settings, name)) clash = { name, points }
      else change(addMask(settings, name, points))
      read = as
    } catch (cause) {
      error = `Couldn’t import ${fileName}. ${cause instanceof Error ? cause.message : ''}`
    }
    input.value = ''
  }

  /**
   * @param {File} file
   * @param {File | undefined} ini Stellarium's landscape.ini, if chosen with it
   */
  async function readText(file, ini) {
    const { format, points } = parseHorizon(await file.text(), { fileName: file.name, settings: await ini?.text() })
    return { points, as: READ_AS[format] }
  }
</script>

{#if offline.ready}<p class="muted" role="status">Ready to use offline</p>{/if}

<section>
  <h2>Site</h2>
  <SiteForm
    bind:this={siteForm}
    site={settings.site}
    onsave={(site) => {
      settings.site = site
      askToKeepData()
    }}
  />
  <KeptData kept={keeping.kept} />
</section>

<section>
  <h2>{settings.horizons.length > 1 ? 'Tree lines' : 'Tree line'}</h2>
  {#if editing}
    <p>Editing <strong>{editing.name}</strong>. Nothing changes until you save.</p>
    <HorizonEditor
      points={editing.points}
      isNew={editing.id === null}
      onsave={saveEdit}
      oncancel={() => (editing = null)}
    />
  {:else}
    {#if mask}
      <MaskList
        masks={settings.horizons}
        chosenId={settings.horizonId}
        onchoose={(id) => {
          settings.horizonId = id
          read = ''
        }}
        onrename={(id, name) => change(renameMask(settings, id, name))}
        onremove={(id) => {
          change(removeMask(settings, id))
          read = ''
        }}
      />
      <HorizonChart points={mask.points} />
      {#if mask.compassNorth}
        <p class="muted north">
          <span>North from the compass</span>
          {#if support.touch}<button type="button" class="button" onclick={checkNorth}>Check north</button>{/if}
        </p>
        {#if unchecked?.mask === mask}
          <p class="in-view" role="alert" bind:this={uncheckedLine}>{unchecked.reason}</p>
        {/if}
      {/if}
      <!-- A new one for each mask, so what was said about saving one doesn't stay under another. -->
      {#key mask}
        <SaveMask name={mask.name} points={mask.points}>
          <button
            type="button"
            class="button"
            aria-label="Edit {mask.name}"
            onclick={() => edit($state.snapshot(mask))}>Edit</button
          >
        </SaveMask>
      {/key}
      {#if highest}
        <p class="muted">Highest trees: {Math.round(highest.alt)}° at {Math.round(highest.az)}°</p>
      {/if}
    {:else}
      <p>Import your horizon from Observer Pro, Stellarium, N.I.N.A. or Telescopius, or draw one here.</p>
    {/if}
    <div class="actions">
      <label class="button">
        Import mask
        <input type="file" accept=".hzn,.png,.txt,.hrz,.ini,.zip" multiple onchange={importMask} />
      </label>
      {#if !mask}
        <button
          type="button"
          class="button"
          onclick={() => edit({ id: null, name: 'Tree line', points: openHorizon() })}>Start with an open horizon</button
        >
      {/if}
      {#if support.touch}
        <button
          type="button"
          class="button"
          aria-describedby={blocker ? 'trace-blocker' : undefined}
          onclick={trace}>Trace with this phone</button
        >
      {/if}
    </div>
    {#if support.touch && blocker}
      {#if refused && blocker.kind === 'device'}
        <p id="trace-blocker" class="error in-view" role="alert" bind:this={blockerLine}>{blocker.reason}</p>
      {:else}
        <p id="trace-blocker" class="muted">{blocker.reason}</p>
      {/if}
    {/if}
    {#if read}<p class="in-view" role="status" bind:this={readLine}>{read}</p>{/if}
    <p class="muted">
      Reads Observer Pro, Stellarium, N.I.N.A. and Telescopius horizons. Observer Pro’s maker didn’t make or endorse
      ZenithQueue.
    </p>
    {#if clash}
      <div class="ask" role="group" aria-labelledby="clash-question">
        <p id="clash-question">A mask named <strong>{clash.name}</strong> is already saved.</p>
        <div class="actions">
          <button type="button" class="button" onclick={replaceExisting}>Replace it</button>
          <button type="button" class="button" onclick={keepBoth}>Keep both</button>
          <button
            type="button"
            class="button"
            onclick={() => {
              clash = null
              read = ''
            }}>Cancel</button
          >
        </div>
      </div>
    {/if}
    {#if error}<p role="alert" class="error">{error}</p>{/if}
  {/if}
  {#if tracing && settings.site}
    <HorizonTrace
      site={$state.snapshot(settings.site)}
      hasMask={!!mask}
      onsave={saveTrace}
      oncancel={() => (tracing = false)}
      onrecorded={async (made) => (recorded = await made)}
    />
  {/if}
  {#if recorded}<TraceRecording {recorded} onclose={() => (recorded = null)} />{/if}
  {#if checking && settings.site}
    <HorizonTrace
      site={$state.snapshot(settings.site)}
      hasMask
      line={checking.points}
      onsave={saveCheck}
      oncancel={() => (checking = null)}
    />
  {/if}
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
  forecastOn={!!settings.cloudForecast}
  onexport={exportSettings}
  onrestore={restoreSettings}
/>

<p><a href="#credits">Credits and licenses</a></p>

<style>
  .in-view {
    scroll-margin-bottom: max(8px, env(safe-area-inset-bottom));
  }
  .north {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
  }
  .north .button {
    min-height: 44px;
  }
</style>
