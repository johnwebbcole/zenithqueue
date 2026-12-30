<script>
  import { wantsFrames } from '../core/traceSession.js'
  import { drawFound, drawRows, keptHeights, restAfter } from '../core/traceView.js'
  import { nextPicture, readFrame } from '../platform/camera.js'
  import { screenAngle } from '../platform/motion.js'
  import { startFinder } from '../platform/skylineFinder.js'

  /**
   * Reads the camera's picture for the skyline while this is on the page, one frame at a time, and
   * draws what was found over it. It lies over a video that fills its box with `object-fit: cover`.
   * @type {{
   *   session: import('../core/traceSession.js').TraceSession,
   *   video: () => HTMLVideoElement | undefined,
   *   resting?: boolean,
   *   onframe: (frame: import('../core/traceSession.js').Frame) => void,
   *   onpicture?: (canvas: HTMLCanvasElement, t: number) => void,
   * }}
   * `resting` is while something else is on show. `onpicture` gets each picture before it is measured.
   */
  const { session, video, resting = false, onframe, onpicture } = $props()

  const wanted = $derived(!resting && wantsFrames(session))
  const found = $derived(session.found)
  const marks = $derived(session.marks)
  // Worked out again only when something is found or marked, not with every reading.
  const heights = $derived(keptHeights({ found, marks }))
  const look = $derived(session.look)
  const matrix = $derived(session.recent.at(-1)?.matrix)
  const drawing = $derived.by(() => {
    if (!look) return null
    if (!look.aims) return { kept: '', seen: drawRows(look), marks: [] }
    return matrix && session.focal ? drawFound({ heights, marks, look, matrix, focal: session.focal }) : null
  })

  /** @param {number} ms */
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

  $effect(() => {
    if (!wanted) return
    let ended = false
    const finder = startFinder()
    // Never put on the page, and gone with the last frame when this ends.
    const canvas = document.createElement('canvas')
    async function watch() {
      while (!ended) {
        const screen = video()
        if (screen) await nextPicture(screen)
        if (ended) return
        const t = performance.now()
        const angle = screenAngle()
        const frame = screen && readFrame(screen, canvas)
        if (frame) {
          onpicture?.(canvas, t)
          const { width, height } = frame
          const skyline = await finder.find(frame)
          if (ended) return
          onframe({ t, width, height, angle, skyline })
        }
        await wait(restAfter(performance.now() - t))
      }
    }
    void watch()
    return () => {
      ended = true
      finder.stop()
    }
  })
</script>

{#if drawing && look}
  <!-- Cropped just as the video is, so a row of the frame falls where the picture shows it. -->
  <svg class="found" viewBox="0 0 {look.width} {look.height}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    {#each ['under', 'over'] as layer (layer)}
      <path class={['seen', layer]} d={drawing.seen} />
      <path class={['kept', layer]} d={drawing.kept} />
    {/each}
    {#each drawing.marks as { x, y }, i (i)}
      <path class="dot under" d="M{x} {y}h0" />
      <path class="dot over" d="M{x} {y}h0" />
    {/each}
  </svg>
{/if}
<div class="middle"></div>

<style>
  .found {
    position: absolute;
    width: 100%;
    height: 100%;
    fill: none;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .found path {
    vector-effect: non-scaling-stroke;
  }
  /* A bright line inside a dark one, to be seen on a bright sky and on dark trees. */
  .under {
    stroke: #000;
  }
  .over {
    stroke: var(--accent);
  }
  .kept.under {
    stroke-width: 9;
  }
  .kept.over {
    stroke-width: 4;
  }
  /* Told from what is kept by its dashes, not by color. */
  .seen {
    stroke-linecap: butt;
    stroke-dasharray: 7 6;
  }
  .seen.under {
    stroke-width: 6;
  }
  .seen.over {
    stroke: #fff;
    stroke-width: 2.5;
  }
  .dot.under {
    stroke-width: 18;
  }
  .dot.over {
    stroke: #fff;
    stroke-width: 11;
  }
  .middle {
    position: absolute;
    top: 50%;
    right: 0;
    left: 0;
    height: 1px;
    margin-top: -0.5px;
    background: rgb(255 255 255 / 60%);
    box-shadow: 0 0 0 1px rgb(0 0 0 / 35%);
  }
</style>
