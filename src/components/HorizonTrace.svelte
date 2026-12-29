<script>
  import { untrack } from 'svelte'
  import { brightObjects, sunAim, whyNothing } from '../core/brightObjects.js'
  import { compassName } from '../core/horizon.js'
  import { coverageGaps } from '../core/trace.js'
  import {
    beginTrace,
    canFinish,
    describeGap,
    describeNoCheck,
    describeShift,
    mustRaise,
    nearSun,
    traceStep,
    tracedPoints,
  } from '../core/traceSession.js'
  import { askForMotion } from '../platform/motion.js'
  import TraceAim from './TraceAim.svelte'
  import TraceStrip from './TraceStrip.svelte'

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
  // Worked out again only when a mark is made, not with every reading.
  const points = $derived(tracedPoints({ marks }))
  const direction = $derived(session.recent.at(-1) ?? null)
  const sun = $derived(sunAim(site, now))
  const warning = $derived(nearSun(sun, direction) ? 'Keep the sun out of the picture.' : '')
  const checking = $derived(session.step === 'check-north' || (session.step === 'find-north' && session.resume === 'check-north'))
  const objects = $derived(checking ? brightObjects(site, now, points) : [])
  const target = $derived(objects.find(({ id }) => id === session.target))
  const listing = $derived(session.step === 'check-north' && !session.target)
  /** Something to read or answer is over the camera's picture. */
  const sheet = $derived(asking || session.step === 'gaps' || listing || !!session.proposal)

  const advice = $derived(
    `To go on without tracing, choose Cancel, then Import mask or ${hasMask ? 'Edit' : 'Start with an open horizon'}.`,
  )
  const message = $derived.by(() => {
    if (mustRaise(session)) return 'North found. Raise the phone.'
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
    if (marks.length) asking = true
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
        Stand where your telescope goes. Point the phone at the treetops and mark them, all the way round. It works in
        daylight, and needs no moon or stars.
      </p>
      <p>
        The phone gives the direction and height of each mark. The camera’s picture is only shown to you. It is never
        saved or sent.
      </p>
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
          canMark={session.step === 'mark' || (session.step === 'check-north' && !!session.target)}
          {message}
          {warning}
          {advice}
          cover={session.step === 'find-north' ? findNorth : undefined}
          onaim={(aim) => send({ type: 'aim', aim })}
          onmark={mark}
        >
          <TraceStrip {points} heading={direction?.heading ?? null} />
          <div class="row">
            {#if checking}
              <button type="button" class="button" onclick={() => send({ type: 'back' })}>Choose another</button>
              <button type="button" class="button" onclick={() => send({ type: 'skip' })}>Skip</button>
            {:else}
              <button type="button" class="button" disabled={!marks.length} onclick={() => send({ type: 'undo' })}>
                Undo last
              </button>
              <span>{points.length === 1 ? '1 mark' : `${points.length} marks`}</span>
              <button
                type="button"
                class="button"
                disabled={!canFinish(session)}
                onclick={() => send({ type: 'finish', date: new Date() })}>Finish</button
              >
            {/if}
          </div>
        </TraceAim>
      </div>

      {#if asking}
        <div class="text sheet" role="group" aria-labelledby="drop-question">
          <p id="drop-question"><strong>Drop this trace?</strong></p>
          <p>Its marks are not saved.</p>
          <div class="actions">
            <button type="button" class="button" onclick={oncancel}>Drop it</button>
            <button type="button" class="button main" onclick={() => (asking = false)}>Keep it</button>
          </div>
        </div>
      {:else if session.step === 'gaps'}
        <div class="text sheet" role="group" aria-label="Stretches with no mark">
          {#each coverageGaps(points) as gap (gap.from)}
            <p>{describeGap(gap)}</p>
          {/each}
          <p>The line will run straight across.</p>
          <TraceStrip {points} heading={null} />
          <div class="actions">
            <button type="button" class="button" onclick={() => send({ type: 'finish-anyway', date: new Date() })}>
              Finish anyway
            </button>
            <button type="button" class="button main" onclick={() => send({ type: 'keep-marking' })}>Keep marking</button>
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
          <TraceStrip points={session.proposal.points} heading={null} />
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
    {#if marks.length}<p>The marks you made are kept.</p>{/if}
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
