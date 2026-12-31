<script>
  import { describeDirection } from '../core/traceSession.js'
  import { startCamera } from '../platform/camera.js'
  import { watchAim } from '../platform/motion.js'
  import { keepAwake } from '../platform/wakeLock.js'

  /**
   * The camera's picture with a crosshair, where it points, and **Mark**. The camera and the motion
   * sensors run for as long as this is on the page and the page is on show.
   * @type {{
   *   direction: { heading: number | null, height: number } | null,
   *   canMark: boolean,
   *   hideMark?: boolean,
   *   hideDirection?: boolean,
   *   message?: string,
   *   warning?: string,
   *   advice?: string,
   *   onaim: (aim: import('../platform/motion.js').Aim | null) => void,
   *   onmark: () => void,
   *   onstream?: (stream: MediaStream | null) => void,
   *   cover?: import('svelte').Snippet,
   *   picture?: import('svelte').Snippet<[() => HTMLVideoElement | undefined]>,
   *   beside?: import('svelte').Snippet,
   *   children?: import('svelte').Snippet,
   * }}
   * `direction` is what to show, from true north. `onaim` gets the phone's own readings, and null
   * when they stop. `onstream` gets the camera's picture, and null just before it stops. `advice` says
   * what else to do if the camera or the sensors fail. `warning` is what must change now, in a few words. `cover` hides the picture. `picture` is drawn over it while the camera runs, and gets a way to reach the video.
   * `children` go between the direction and Mark, and `beside` goes next to Mark.
   */
  const { direction, canMark, message = '', warning = '', advice = '', onaim, onmark, onstream, cover, picture, beside, children, hideMark = false, hideDirection = false } = $props()

  /** With no reading for this long, in milliseconds, the sensors are taken to be off. */
  const SILENT_MS = 5000

  /** @type {HTMLVideoElement | undefined} */
  let video
  let showing = $state(false)
  let cameraProblem = $state('')
  let silent = $state(false)
  const problem = $derived(
    cameraProblem ||
      (silent ? 'The motion sensors are sending nothing. Allow them for this site in the browser’s settings, then try again.' : ''),
  )

  /** Ends what is running, if anything is. @type {(() => void) | null} */
  let end = null

  /** @param {HTMLVideoElement} screen */
  function run(screen) {
    let ended = false
    /** @type {{ stop: () => void } | null} */
    let camera = null
    cameraProblem = ''
    silent = false
    const waiting = setTimeout(() => (silent = true), SILENT_MS)
    const stopAim = watchAim((aim) => {
      clearTimeout(waiting)
      silent = false
      onaim(aim)
    })
    startCamera(screen).then(
      (started) => {
        // The answer can come after the screen was left.
        if (ended) return started.stop()
        camera = started
        showing = true
        if (screen.srcObject instanceof MediaStream) onstream?.(screen.srcObject)
      },
      (cause) => {
        if (!ended) cameraProblem = cause.message
      },
    )
    return () => {
      ended = true
      clearTimeout(waiting)
      stopAim()
      if (camera) onstream?.(null)
      camera?.stop()
      showing = false
      onaim(null)
    }
  }

  function stop() {
    end?.()
    end = null
  }
  function restart() {
    stop()
    if (video && document.visibilityState === 'visible') end = run(video)
  }

  /** @param {HTMLVideoElement} screen */
  function attach(screen) {
    video = screen
    restart()
    return stop
  }
  $effect(() => keepAwake())

  const marking = $derived(canMark && !hideMark && showing && !problem && !cover)
</script>

<svelte:document onvisibilitychange={() => (document.visibilityState === 'visible' ? restart() : stop())} />

<div class="aim">
  <!-- Tapping the picture is a second way to do what the Mark button does. -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="view" onclick={() => marking && onmark()}>
    <video muted playsinline aria-hidden="true" {@attach attach}></video>
    {#if showing}{@render picture?.(() => video)}{/if}
    <svg class="crosshair" viewBox="-40 -40 80 80" aria-hidden="true">
      {#each ['under', 'over'] as layer (layer)}
        <path class={layer} d="M-38 0H-8M8 0H38M0 -38V-8M0 8V38" />
        <circle class={layer} r="22" />
      {/each}
      <circle class="center" r="2" />
    </svg>
    {#if problem}
      <div class="cover">
        <p role="alert">{problem}</p>
        {#if advice}<p class="muted">{advice}</p>{/if}
        <button type="button" class="button" onclick={restart}>Try again</button>
      </div>
    {:else if cover}
      <div class="cover">{@render cover()}</div>
    {/if}
    <!-- Under the crosshair, where someone turning with care is looking. -->
    <p role="alert" class={{ warning }}>{warning}</p>
    <div class="notes">
      <p role="status" class={{ note: message && !problem && !cover }}>{problem || cover ? '' : message}</p>
    </div>
  </div>
  <div class="side">
    {#if !hideDirection}
      <p class="readout">
        {#if direction && direction.heading !== null}
          Direction {describeDirection(direction.heading, direction.height)}
        {:else}
          Direction not known {direction ? 'this close to straight up or down' : 'yet'}
        {/if}
      </p>
    {/if}
    {@render children?.()}
    <div class="buttons">
      {@render beside?.()}
      {#if !hideMark}<button type="button" class="mark" disabled={!marking} onclick={onmark}>Mark</button>{/if}
    </div>
  </div>
</div>

<style>
  .aim {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }
  .view {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    container-type: size;
    background: #000;
    /* Two quick marks don't zoom the page. */
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
  }
  video {
    position: absolute;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .crosshair {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 96px;
    height: 96px;
    margin: -48px 0 0 -48px;
    fill: none;
  }
  /* Dark under light, to be seen on a bright sky and on dark trees. */
  .under {
    stroke: rgb(0 0 0 / 70%);
    stroke-width: 5;
  }
  .over {
    stroke: #fff;
    stroke-width: 2;
  }
  .center {
    fill: var(--accent);
    stroke: #000;
    stroke-width: 0.5;
  }
  .cover {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: safe center;
    overflow-y: auto;
    padding: 16px 24px;
    background: var(--bg);
    text-align: center;
  }
  .cover p {
    margin: 0 0 12px;
  }
  .notes {
    position: absolute;
    inset: 8px 8px auto;
    pointer-events: none;
  }
  .notes p {
    margin: 0 0 6px;
  }
  .note {
    padding: 8px 12px;
    border-radius: 6px;
    background: rgb(11 13 18 / 85%);
  }
  .warning {
    position: absolute;
    top: calc(50% + 56px);
    left: 50%;
    width: max-content;
    max-width: calc(100% - 16px);
    margin: 0;
    translate: -50%;
    padding: 8px 16px;
    border-radius: 8px;
    background: var(--accent);
    color: var(--bg);
    font-size: 1.375rem;
    font-weight: 700;
    text-align: center;
    pointer-events: none;
  }
  /* No room under the crosshair, so over it, in place of the rest. */
  @container (max-height: 240px) {
    .warning {
      top: 8px;
      padding: 4px 12px;
      font-size: 1.125rem;
    }
  }
  .side {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px max(16px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom))
      max(16px, env(safe-area-inset-left));
  }
  .readout {
    margin: 0;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  .buttons {
    display: flex;
    gap: 8px;
  }
  .mark {
    flex: 1;
    min-height: 64px;
    border: 0;
    border-radius: 10px;
    background: var(--accent);
    color: var(--bg);
    font: inherit;
    font-size: 1.25rem;
    font-weight: 650;
    cursor: pointer;
    touch-action: manipulation;
  }
  .mark:disabled {
    background: var(--line);
    color: var(--muted);
    cursor: default;
  }
  /* A phone on its side. */
  @media (orientation: landscape) and (max-height: 540px) {
    .aim {
      flex-direction: row;
    }
    .side {
      flex: 0 0 min(46%, 360px);
      justify-content: end;
      overflow-y: auto;
      padding-left: 16px;
    }
  }
</style>
