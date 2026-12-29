<script>
  import { untrack } from 'svelte'
  import { brightObjects, sunAim, whyNothing } from '../core/brightObjects.js'
  import { compassName, wrap360 } from '../core/horizon.js'
  import {
    beginTrace,
    canFinish,
    describeGap,
    describeNoCheck,
    describeShift,
    describeSweep,
    goesRound,
    howMade,
    measureProgress,
    missingParts,
    mustRaise,
    nearSun,
    traceGaps,
    traceStep,
    wholeLine,
  } from '../core/traceSession.js'
  import { askForMotion } from '../platform/motion.js'
  import TraceAim from './TraceAim.svelte'
  import TraceStrip from './TraceStrip.svelte'
  import TraceSweep from './TraceSweep.svelte'

  /**
   * Tracing a tree line with the phone, over the whole screen.
   * @type {{
   *   site: import('../core/sky.js').Site,
   *   hasMask: boolean,
   *   onsave: (traced: import('../core/traceSession.js').Traced) => void,
   *   oncancel: () => void,
   * }}
   */
  const { site, hasMask, onsave, oncancel } = $props()

  /** How often the sun, moon and stars are looked up again, in milliseconds. */
  const SKY_MS = 5000

  // Replaced whole with every reading, so no proxies.
  let session = $state.raw(untrack(() => beginTrace(site, new Date())))
  let now = $state.raw(new Date())
  let refused = $state('')
  let asking = $state(false)

  /** @param {import('../core/traceSession.js').TraceEvent} event */
  function send(event) {
    const was = session.step
    session = traceStep(session, event)
    if (session.result && was !== 'done') onsave(session.result)
  }

  $effect(() => {
    const timer = setInterval(() => (now = new Date()), SKY_MS)
    return () => clearInterval(timer)
  })

  const marks = $derived(session.marks)
  const found = $derived(session.found)
  // Worked out again only when something is marked or found, not with every reading.
  const parts = $derived({ found, marks })
  const points = $derived(wholeLine(parts))
  const gaps = $derived(traceGaps(parts))
  const round = $derived(goesRound(parts))
  const made = $derived(howMade(parts))
  /** With nothing swept, the chart is only of marks, and a gap between two is not worth showing. */
  const missing = $derived(made.swept || session.step === 'sweep' ? missingParts(parts) : [])
  const covered = $derived(360 - Math.round(missing.reduce((sum, { from, to }) => sum + (wrap360(to - from) || 360), 0)))
  const direction = $derived(session.recent.at(-1) ?? null)
  const sun = $derived(sunAim(site, now))
  const looking = $derived(session.step === 'measure' || session.step === 'sweep')
  const warning = $derived.by(() => {
    if (nearSun(sun, direction)) return 'Keep the sun out of the picture.'
    return looking && (session.trouble === 'fast' || session.trouble === 'glare') ? describeSweep(session) : ''
  })
  const checking = $derived(session.step === 'check-north' || (session.step === 'find-north' && session.resume === 'check-north'))
  const objects = $derived(checking ? brightObjects(site, now, points) : [])
  const target = $derived(objects.find(({ id }) => id === session.target))
  const listing = $derived(session.step === 'check-north' && !session.target)
  /** Something to read or answer is over the camera's picture. */
  const sheet = $derived(asking || session.stuck || session.step === 'gaps' || listing || !!session.proposal)

  const advice = $derived(
    `To go on without tracing, choose Cancel, then Import mask or ${hasMask ? 'Edit' : 'Start with an open horizon'}.`,
  )
  const message = $derived.by(() => {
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

  /** Motion is asked for first, straight from the tap, or an iPhone refuses it. */
  async function start() {
    const asked = askForMotion()
    refused = ''
    const answer = await asked
    if (answer === 'granted') send({ type: 'start' })
    else if (answer === 'denied') {
      refused = 'The motion sensors were not allowed. Allow them for this site in the browser’s settings, then try again.'
    } else refused = 'This browser offers no motion sensors, which a trace needs.'
  }

  function cancel() {
    if (points.length) asking = true
    else oncancel()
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
    <h2 id="trace-title">{checking ? 'Check north (optional)' : 'Trace a tree line'}</h2>
    <button type="button" class="button" onclick={cancel}>Cancel</button>
  </header>

  {#if session.step === 'intro'}
    <div class="text">
      <p>
        Stand where your telescope goes, hold the phone up and turn slowly on the spot. The app finds where the sky
        stops, all the way round. It works by day, clear or cloudy, and needs no moon or stars.
      </p>
      <p>It draws the line it found over the picture. If a stretch is wrong, choose Pause and mark over it.</p>
      <p>The camera’s picture is measured on this device and dropped. It is never saved or sent.</p>
      <p>Never point the camera at the sun.</p>
      <p class="muted">Your browser may ask to use the motion sensors and the camera.</p>
      {#if refused}
        <p role="alert" class="error">{refused}</p>
        <p class="muted">{advice}</p>
      {/if}
      <button type="button" class="button main" onclick={start}>{refused ? 'Try again' : 'Start'}</button>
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
          hideMark={session.step === 'measure'}
          {picture}
          beside={checking || session.step === 'find-north' ? undefined : beside}
        >
          {#if session.step === 'measure'}
            <progress aria-label="Tilt seen so far" value={measureProgress(session)}></progress>
          {:else}
            <TraceStrip {points} {marks} {missing} heading={direction?.heading ?? null} />
          {/if}
          {#if session.step !== 'measure' || points.length}
            <div class="row">
              {#if checking}
                <button type="button" class="button" onclick={() => send({ type: 'back' })}>Choose another</button>
                <button type="button" class="button" onclick={() => send({ type: 'skip' })}>Skip</button>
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
          <p>Nothing of it is saved.</p>
          <div class="actions">
            <button type="button" class="button" onclick={oncancel}>Drop it</button>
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
      {:else if session.step === 'gaps'}
        <div class="text sheet" role="group" aria-label="Stretches with nothing">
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
      {:else if session.proposal}
        <div class="text sheet" role="group" aria-label="The north check">
          <p>{describeShift(session.proposal.shift, session.proposal.name)}</p>
          {#if session.proposal.large}
            <p>
              <strong>
                That is a long way. {session.proposal.kind === 'moon' ? 'Was the moon in the crosshair?' : 'Is it the right star?'}
              </strong>
            </p>
          {/if}
          <TraceStrip points={session.proposal.points} marks={made.swept ? [] : session.proposal.points} heading={null} />
          <div class="actions">
            <button type="button" class="button" onclick={() => send({ type: 'retry' })}>Mark it again</button>
            <button type="button" class="button" onclick={() => send({ type: 'back' })}>Choose another</button>
            <button type="button" class={['button', { main: !session.proposal.large }]} onclick={() => send({ type: 'accept' })}>
              Save
            </button>
          </div>
        </div>
      {:else if listing}
        <div class="text sheet">
          <p>
            Your tree line is complete. Choose <strong>Skip</strong> to save it with north from the compass. If you like,
            point at one of these first, and the line turns to match.
          </p>
          <button type="button" class="button main" onclick={() => send({ type: 'skip' })}>Skip</button>
          <ul>
            {#each objects as object (object.id)}
              <li>
                <button type="button" class="button" onclick={() => send({ type: 'choose', id: object.id })}>
                  {object.name}: {compassName(object.az)}, {Math.round(object.alt)}° high
                </button>
              </li>
            {:else}
              <li>{describeNoCheck(whyNothing(site, now))}</li>
            {/each}
          </ul>
        </div>
      {/if}
    </div>
  {/if}
</dialog>

{#snippet picture(/** @type {() => HTMLVideoElement | undefined} */ video)}
  {#if looking}
    <TraceSweep {session} {video} resting={sheet} onframe={(frame) => send({ type: 'frame', frame })} />
  {/if}
{/snippet}

{#snippet beside()}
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
    {#if session.north === 'hold-flat'}
      <p><strong>Hold the phone flat and still, screen up, for 2 seconds.</strong></p>
      <p>That is how it finds north. Keep it away from metal.</p>
    {:else if session.north === 'none'}
      <p><strong>This device doesn’t say which way it faces, so it can’t trace a tree line.</strong></p>
      <p class="muted">{advice}</p>
    {:else}
      <p>Starting the motion sensors…</p>
    {/if}
    {#if points.length}<p>What you have so far is kept.</p>{/if}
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
  progress {
    width: 100%;
    height: 16px;
    accent-color: var(--accent);
  }
  ul {
    display: grid;
    gap: 8px;
    margin: 16px 0 0;
    padding: 0;
    list-style: none;
  }
  li .button {
    width: 100%;
    text-align: left;
  }
</style>
