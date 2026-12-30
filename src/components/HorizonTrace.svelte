<script>
  import { untrack } from 'svelte'
  import { brightObjects, sunAim, whyNothing } from '../core/brightObjects.js'
  import { compassName, wrap360 } from '../core/horizon.js'
  import {
    beginCheck,
    beginTrace,
    canFinish,
    describeDrift,
    describeGap,
    describeSweep,
    goesRound,
    howMade,
    isLooking,
    measureProgress,
    missingParts,
    mustRaise,
    nearSun,
    traceGaps,
    traceStep,
    wholeLine,
  } from '../core/traceSession.js'
  import { tripodGuide } from '../core/tripod.js'
  import { versionLabel } from '../core/version.js'
  import { askForMotion } from '../platform/motion.js'
  import { recordTrace } from '../platform/recordTrace.js'
  import TraceAim from './TraceAim.svelte'
  import TraceNorthCheck from './TraceNorthCheck.svelte'
  import TraceStrip from './TraceStrip.svelte'
  import TraceSweep from './TraceSweep.svelte'
  import TraceTripod from './TraceTripod.svelte'
  import TraceTripodAsk from './TraceTripodAsk.svelte'

  /**
   * Tracing a tree line with the phone, over the whole screen. Given a saved `line`, only its north is
   * checked, and `onsave` gets it turned to match.
   * @type {{
   *   site: import('../core/sky.js').Site,
   *   hasMask: boolean,
   *   line?: import('../core/horizon.js').HorizonPoint[],
   *   onsave: (traced: import('../core/traceSession.js').Traced) => void,
   *   oncancel: () => void,
   *   onrecorded?: (recorded: Promise<import('../platform/recordTrace.js').Recorded>) => void,
   * }}
   * `onrecorded` gets the recording, if one was asked for, just before either of the others is called.
   */
  const { site, hasMask, line, onsave, oncancel, onrecorded } = $props()

  /** How often the sun, moon and stars are looked up again, in milliseconds. */
  const SKY_MS = 5000
  const RECORDING = { on: 'Recording', 'no-video': 'Recording, no video', full: 'Recording is full' }

  // Replaced whole with every reading, so no proxies.
  let session = $state.raw(untrack(() => (line ? beginCheck(site, new Date(), line) : beginTrace(site, new Date()))))
  let now = $state.raw(new Date())
  let refused = $state('')
  let asking = $state(false)
  /** Whether to record the trace. Off each time, since it keeps the camera's picture. */
  let record = $state(false)
  /** @type {import('../platform/recordTrace.js').TraceRecorder | null} */
  let recorder = null
  /** How the recording is going, or '' with none. @type {'' | 'on' | 'no-video' | 'full'} */
  let recording = $state('')

  /** @param {import('../core/traceSession.js').TraceEvent} event */
  function send(event) {
    const was = session
    session = traceStep(session, event)
    recorder?.event(event, was, session)
    if (session.result && was.step !== 'done') {
      handOver()
      onsave(session.result)
    }
  }

  function startRecording() {
    recorder = recordTrace({
      declination: session.declination,
      app: versionLabel(__APP_VERSION__, __APP_COMMIT__),
      onchange: (what) => {
        if (recording !== 'full') recording = what
      },
    })
    recording = 'on'
  }
  /** The recording goes to whoever opened this, since closing it ends everything here. */
  function handOver() {
    if (recorder) onrecorded?.(recorder.finish())
    recorder = null
  }
  function leave() {
    handOver()
    oncancel()
  }
  // Leaving the screen drops the trace, and this with it.
  $effect(() => () => recorder?.drop())

  $effect(() => {
    const timer = setInterval(() => (now = new Date()), SKY_MS)
    return () => clearInterval(timer)
  })

  const marks = $derived(session.marks)
  const found = $derived(session.found)
  // Worked out again only when something is marked or found, not with every reading.
  const parts = $derived({ found, marks })
  const later = $derived(!!session.line)
  const points = $derived(session.line ?? wholeLine(parts))
  const gaps = $derived(traceGaps(parts))
  const round = $derived(goesRound(parts))
  const made = $derived(howMade(parts))
  /** With nothing swept, the chart is only of marks, and a gap between two is not worth showing. */
  const missing = $derived(made.swept || session.step === 'sweep' ? missingParts(parts) : [])
  const covered = $derived(360 - Math.round(missing.reduce((sum, { from, to }) => sum + (wrap360(to - from) || 360), 0)))
  const direction = $derived(session.recent.at(-1) ?? null)
  const sun = $derived(sunAim(site, now))
  const looking = $derived(isLooking(session))
  const tripod = $derived(session.tripod)
  /** Getting a tripod ready, when there is nothing to draw, take back or finish yet. */
  const settingUp = $derived(!!tripod && (session.step === 'tilt' || (session.step === 'find-north' && session.resume === 'clamp')))
  /** The tripod's own instructions stand in for the rest. Checking north on a star is as it is by hand. */
  const guide = $derived(tripod ? tripodGuide(session) : null)
  const warning = $derived.by(() => {
    if (nearSun(sun, direction)) return 'Keep the sun out of the picture.'
    return looking && !tripod && (session.trouble === 'fast' || session.trouble === 'glare') ? describeSweep(session) : ''
  })
  const checking = $derived(session.step === 'check-north' || (session.step === 'find-north' && session.resume === 'check-north'))
  const objects = $derived(checking ? brightObjects(site, now, points) : [])
  const target = $derived(objects.find(({ id }) => id === session.target))
  const listing = $derived(session.step === 'check-north' && !session.target)
  /** Something to read or answer is over the camera's picture. */
  const asksTripod = $derived(
    session.step === 'cut-off' || (tripod?.moved ?? null) !== null || (!!tripod?.lost && session.step === 'find-north' && !checking),
  )
  const sheet = $derived(asking || session.stuck || session.step === 'gaps' || asksTripod || listing || !!session.proposal)

  const advice = $derived(
    later
      ? 'Your tree line stays as it is. Choose Cancel to go back.'
      : `To go on without tracing, choose Cancel, then Import mask or ${hasMask ? 'Edit' : 'Start with an open horizon'}.`,
  )
  const message = $derived.by(() => {
    if (guide?.title) return session.notice
    if (mustRaise(session)) return 'North found. Raise the phone.'
    if (looking) {
      const words = describeSweep(session, round)
      return words === warning ? '' : words
    }
    if (session.notice) return session.notice
    if (checking) return target ? `Center ${nameOf(target)} in the crosshair, then choose Mark.` : 'Center it in the crosshair, then choose Mark.'
    if (marks.length) return ''
    return 'Put the crosshair on a treetop and choose Mark, or tap the picture. Go all the way round, low places too.'
  })
  const nameOf = (/** @type {{ kind: 'moon' | 'star', name: string }} */ { kind, name }) => (kind === 'moon' ? 'the moon' : name)

  /**
   * Motion is asked for first, straight from the tap, or an iPhone refuses it.
   * @param {boolean} [onTripod]
   */
  async function start(onTripod = false) {
    const asked = askForMotion()
    refused = ''
    const answer = await asked
    if (answer === 'granted') {
      if (record) startRecording()
      send({ type: 'start', tripod: onTripod })
    } else if (answer === 'denied') {
      refused = 'The motion sensors were not allowed. Allow them for this site in the browser’s settings, then try again.'
    } else refused = 'This browser offers no motion sensors, which a trace needs.'
  }

  function cancel() {
    if (points.length && !later) asking = true
    else leave()
  }

  const mark = () => send(checking ? { type: 'check', date: new Date() } : { type: 'mark' })

  /** @param {HTMLDialogElement} dialog */
  function open(dialog) {
    dialog.showModal()
    // Otherwise the browser picks the first button, which is Cancel.
    const first = dialog.querySelector('button.main')
    if (first instanceof HTMLElement) first.focus()
  }
</script>

<dialog
  aria-labelledby="trace-title"
  {@attach open}
  oncancel={(event) => {
    event.preventDefault()
    if (asking) asking = false
    else cancel()
  }}
  onclose={(event) => {
    // Some browsers close it at a second Escape, whatever the page says.
    event.currentTarget.showModal()
    cancel()
  }}
>
  <header>
    <h2 id="trace-title">{checking || later ? 'Check north (optional)' : 'Trace a tree line'}</h2>
    <!-- It ends with the line, before any check of north. -->
    {#if recording && !checking}<p class="recording" role="status">{RECORDING[recording]}</p>{/if}
    <button type="button" class="button" onclick={cancel}>Cancel</button>
  </header>

  {#if session.step === 'intro'}
    <div class="text">
      {#if later}
        <p>
          Stand where you traced it. Point the phone at the moon or a bright star and choose Mark, and the whole tree
          line turns to match.
        </p>
        <p>This is optional. The tree line is ready to use as it is.</p>
        <p>The camera is only for aiming. Nothing from it is saved or sent.</p>
      {:else}
        <p>
          Stand where your telescope goes, hold the phone up and turn slowly on the spot. The app finds where the sky
          stops, all the way round. It works by day, clear or cloudy, and needs no moon or stars.
        </p>
        <p>With the phone clamped to a tripod, it first helps you level it and point it north.</p>
        <p>It draws the line it found over the picture. If a stretch is wrong, choose Pause and mark over it.</p>
        {#if record}
          <p>The camera’s picture is measured on this device, and kept in the recording. It is never sent.</p>
        {:else}
          <p>The camera’s picture is measured on this device and dropped. It is never saved or sent.</p>
        {/if}
      {/if}
      <p>Never point the camera at the sun.</p>
      <p class="muted">Your browser may ask to use the motion sensors and the camera.</p>
      {#if refused}
        <p role="alert" class="error">{refused}</p>
        <p class="muted">{advice}</p>
      {/if}
      {#if later}
        <button type="button" class="button main" onclick={() => start()}>{refused ? 'Try again' : 'Start'}</button>
      {:else}
        <label class="record">
          <input type="checkbox" bind:checked={record} aria-describedby="record-hint" />
          Record this trace, to find out what went wrong
        </label>
        <p class="muted" id="record-hint">
          Keeps the camera’s video and the sensor readings on this phone until you save or drop them. They show your
          yard.
        </p>
        <p id="how-held"><strong>{refused ? 'Try again, with the phone:' : 'Start, with the phone:'}</strong></p>
        <div class="actions" role="group" aria-labelledby="how-held">
          <button type="button" class="button main" onclick={() => start()}>In my hand</button>
          <button type="button" class="button" onclick={() => start(true)}>On a tripod</button>
        </div>
      {/if}
    </div>
  {:else}
    <div class="body">
      <div class="under" inert={sheet}>
        <TraceAim
          {direction}
          canMark={session.step === 'sweep' || session.step === 'mark' || (session.step === 'check-north' && !!session.target)}
          {message}
          {warning}
          {advice}
          cover={session.step === 'find-north' ? findNorth : undefined}
          onaim={(aim) => send({ type: 'aim', aim })}
          onmark={mark}
          onstream={(stream) => recorder?.camera(stream)}
          hideMark={session.step === 'measure' || !!guide?.next || settingUp}
          hideDirection={!!guide?.title || settingUp}
          {picture}
          beside={checking || session.step === 'find-north' ? undefined : beside}
        >
          {#if guide?.title}
            <TraceTripod {session} {guide} {missing} {covered} />
          {/if}
          {#if session.step === 'measure' || (session.step === 'tilt' && session.focal === null)}
            <progress aria-label="Tilt seen so far" value={measureProgress(session)}></progress>
          {:else if !guide?.title && !settingUp}
            <!-- On a tripod the ring stands in for it. -->
            <TraceStrip {points} {marks} {missing} heading={direction?.heading ?? null} />
          {/if}
          <!-- A saved line has nothing to choose another of until one is chosen. -->
          {#if (session.step !== 'measure' || points.length) && (!later || session.target) && (session.step === 'close' || !(guide?.next || settingUp))}
            <div class="row">
              {#if checking}
                <button type="button" class="button" onclick={() => send({ type: 'back' })}>Choose another</button>
                {#if !later}
                  <button type="button" class="button" onclick={() => send({ type: 'skip' })}>Skip</button>
                {/if}
              {:else}
                <button type="button" class="button" disabled={!marks.length} onclick={() => send({ type: 'undo' })}>
                  Undo last
                </button>
                <span>
                  {#if missing.length || made.swept}
                    {covered}° of 360°
                  {:else}
                    {points.length === 1 ? '1 mark' : `${points.length} marks`}
                  {/if}
                </span>
                <button
                  type="button"
                  class="button"
                  disabled={!canFinish(parts)}
                  onclick={() => send({ type: 'finish', date: new Date() })}>Finish</button
                >
              {/if}
            </div>
          {/if}
        </TraceAim>
      </div>

      {#if asking}
        <div class="text sheet" role="group" aria-labelledby="drop-question">
          <p id="drop-question"><strong>Drop this trace?</strong></p>
          <p>{recording ? 'Its tree line isn’t saved. You can still save the recording.' : 'Nothing of it is saved.'}</p>
          <div class="actions">
            <button type="button" class="button" onclick={leave}>Drop it</button>
            <button type="button" class="button main" onclick={() => (asking = false)}>Keep it</button>
          </div>
        </div>
      {:else if session.stuck}
        <div class="text sheet" role="group" aria-label="The picture wasn’t measured">
          <p><strong>It couldn’t measure the camera’s picture.</strong></p>
          <p>Choose a clear edge, such as a roof or a treetop against plain sky. Keep it in the middle and tilt slowly.</p>
          <div class="actions">
            <button type="button" class="button" onclick={() => send({ type: 'by-hand' })}>Mark by hand</button>
            <button type="button" class="button main" onclick={() => send({ type: 'measure-again' })}>Try again</button>
          </div>
        </div>
      {:else if asksTripod}
        <TraceTripodAsk {session} canFinish={canFinish(parts)} {gaps} {send} />
      {:else if session.step === 'gaps'}
        <div class="text sheet" role="group" aria-label="Stretches with nothing">
          {#if tripod?.drift}<p>{describeDrift(tripod.drift)}</p>{/if}
          {#each gaps as gap (gap.from)}
            <p>{describeGap(gap)}</p>
          {/each}
          <p>The line will run straight across.</p>
          <TraceStrip {points} {marks} {missing} heading={null} />
          <div class="actions">
            <button type="button" class="button" onclick={() => send({ type: 'finish-anyway', date: new Date() })}>
              Finish anyway
            </button>
            <button type="button" class="button main" onclick={() => send({ type: 'keep-going' })}>
              {session.resume === 'mark' ? 'Keep marking' : 'Keep going'}
            </button>
          </div>
        </div>
      {:else if session.proposal || listing}
        <TraceNorthCheck
          proposal={session.proposal}
          dots={!made.swept && !later}
          {objects}
          why={whyNothing(site, now)}
          {later}
          {send}
        />
      {/if}
    </div>
  {/if}
</dialog>

{#snippet picture(/** @type {() => HTMLVideoElement | undefined} */ video)}
  {#if looking}
    <TraceSweep
      {session}
      {video}
      resting={sheet}
      onframe={(frame) => send({ type: 'frame', frame })}
      onpicture={(canvas, t) => recorder?.picture(canvas, t)}
    />
  {/if}
  {#if session.step === 'point-north' || session.step === 'close'}<div class="upright"></div>{/if}
{/snippet}

{#snippet beside()}
  {#if guide?.next || session.step === 'tilt'}
    {#if session.step === 'tilt' && !tripod?.toward}
      <button type="button" class="button wide" onclick={() => send({ type: 'by-hand' })}>Mark by hand</button>
    {:else if session.step === 'close'}
      <button type="button" class="button beside" onclick={() => send({ type: 'keep-going' })}>Not yet</button>
    {/if}
    {#if guide?.next}
      <button
        type="button"
        class={['button', 'wide', 'next', { main: guide.ready }]}
        onclick={() => send(session.step === 'close' ? { type: 'close', date: new Date() } : { type: 'next' })}>{guide.next}</button
      >
    {/if}
  {:else}{@render besideMark()}{/if}
{/snippet}

{#snippet besideMark()}
  {#if session.step === 'measure'}
    <button type="button" class="button wide" onclick={() => send({ type: 'by-hand' })}>Mark by hand</button>
  {:else if session.step === 'sweep'}
    <button type="button" class="button beside" onclick={() => send({ type: session.paused ? 'resume' : 'pause' })}>
      {session.paused ? 'Resume' : 'Pause'}
    </button>
  {:else}
    <button type="button" class="button beside" onclick={() => send({ type: 'by-sweep' })}>Sweep</button>
  {/if}
{/snippet}

{#snippet findNorth()}
  <div role="status">
    {#if tripod && !checking && (session.north === 'hold-flat' || tripod.relearn)}
      <p class="large"><strong>Hold the phone flat and still, screen up</strong></p>
      <p>For 2 seconds, before you clamp it. That is how it finds north. Keep it away from metal.</p>
    {:else if session.north === 'hold-flat'}
      <p><strong>Hold the phone flat and still, screen up, for 2 seconds.</strong></p>
      <p>That is how it finds north. Keep it away from metal.</p>
    {:else if session.north === 'none'}
      <p><strong>This device doesn’t say which way it faces, so it can’t trace a tree line.</strong></p>
      <p class="muted">{advice}</p>
    {:else}
      <p>Starting the motion sensors…</p>
    {/if}
    {#if points.length && !later}<p>What you have so far is kept.</p>{/if}
  </div>
{/snippet}

<style>
  dialog {
    width: 100vw;
    max-width: none;
    height: 100vh;
    height: 100dvh;
    max-height: none;
    margin: 0;
    padding: 0;
    border: 0;
    overflow: hidden;
    background: var(--bg);
    color: var(--text);
    overscroll-behavior: contain;
  }
  dialog[open] {
    display: flex;
    flex-direction: column;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: max(6px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) 6px
      max(16px, env(safe-area-inset-left));
  }
  h2 {
    margin: 0;
  }
  .button {
    min-height: 44px;
  }
  .record {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
  }
  .record + .muted {
    margin-top: 0;
  }
  .record input {
    flex: none;
    width: 22px;
    height: 22px;
    accent-color: var(--accent);
  }
  .recording {
    margin: 0;
    font-size: 0.875rem;
  }
  button.main {
    background: var(--accent);
    color: var(--bg);
  }
  .body {
    position: relative;
    display: flex;
    flex: 1;
    min-height: 0;
  }
  .under {
    display: flex;
    flex: 1;
    min-width: 0;
  }
  .text {
    overflow-y: auto;
    padding: 8px max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom))
      max(16px, env(safe-area-inset-left));
  }
  .sheet {
    position: absolute;
    inset: 0;
    background: var(--bg);
  }
  .actions {
    margin-top: 16px;
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .row .button {
    padding-inline: 12px;
  }
  /* Beside Mark, and as tall. */
  .wide,
  .beside {
    min-height: 64px;
  }
  .wide {
    flex: 1;
  }
  .beside {
    flex: 0 0 32%;
  }
  .large {
    font-size: 1.5rem;
    line-height: 1.25;
  }
  .next {
    font-size: 1.25rem;
    font-weight: 650;
  }
  /* The line that finds the same spot again at the end of a sweep on a tripod. */
  .upright {
    position: absolute;
    inset: 0 auto 0 50%;
    width: 3px;
    margin-left: -1.5px;
    background: var(--accent);
    box-shadow: 0 0 0 1.5px rgb(0 0 0 / 70%);
  }
  progress {
    width: 100%;
    height: 16px;
    accent-color: var(--accent);
  }
</style>
