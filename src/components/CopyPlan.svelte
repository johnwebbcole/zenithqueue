<script>
  import { toAsiairPlan, toCoordinates } from '../core/asiair.js'
  import { OVERHEAD, shotsFor, waitMinutes } from '../core/frames.js'
  import { cameraAngle } from '../core/framing.js'
  import { frameArcmin } from '../core/gear.js'
  import { GUESSES, countOptions } from '../core/overhead.js'
  import { clockTime } from '../core/tonight.js'
  import CopyButton from './CopyButton.svelte'
  import ExposureFields from './ExposureFields.svelte'

  /**
   * A night's plan for the ASIAIR: the text to paste, and a checklist of what paste can't carry.
   * @type {{
   *   blocks: import('../core/planner.js').Block[],
   *   targets: import('../core/target.js').Target[],
   *   rig: import('../core/gear.js').Rig,
   *   filters: import('../core/gear.js').Filter[],
   *   tz: string,
   *   subSec: number,
   *   dropC: number,
   *   dropNote?: string,
   *   onsubsec: (subSec: number) => void,
   *   ondrop: (dropC: number | undefined) => void,
   *   forecast?: import('svelte').Snippet,
   *   angleFor?: (targetId: string) => number | undefined,
   *   from?: Date | null,
   *   allowances?: import('../core/overhead.js').Allowances,
   * }}
   *
   * `angleFor` gives the camera angle saved for a target with this scope. `from` is when the night
   * was replanned, if it was: a turn already under way is counted from then. `dropNote` says where the
   * drop came from, and `forecast` is the choice to use one.
   */
  const {
    blocks: turns,
    targets,
    rig,
    filters,
    tz,
    subSec,
    dropC,
    dropNote,
    onsubsec,
    ondrop,
    forecast,
    angleFor = () => undefined,
    from = null,
    allowances = GUESSES,
  } = $props()

  const uid = $props.id()
  const clock = (/** @type {Date} */ time) => clockTime(time, tz)

  const blocks = $derived(turns.map((block) => (from && block.start < from ? { ...block, start: from } : block)))
  const planText = $derived(toAsiairPlan(blocks, targets))
  const options = $derived(countOptions({ subSec, dropC, rig, allowances }))
  const shots = $derived(shotsFor(turns, { ...options, from }))
  /** The counts if a turn under way has to be set up again, as after a late start. */
  const afresh = $derived(shotsFor(blocks, options))
  const tenth = (/** @type {number} */ value) => Math.round(value * 10) / 10
  const waits = $derived(waitMinutes(blocks))
  const lines = $derived(
    blocks.map((block, i) => {
      const target = targets.find(({ id }) => id === block.targetId)
      return {
        block,
        target,
        frames: shots[i]?.frames ?? 0,
        framesAfresh: afresh[i]?.frames ?? 0,
        filter: filters.find(({ id }) => id === block.filter)?.name ?? block.filter,
        angle: (target && cameraAngle(target, frameArcmin(rig), angleFor(target.id))) ?? 'not listed',
        wait: waits[i] ?? 0,
        freeFrom: blocks[i - 1]?.end,
        first: blocks.findIndex(({ targetId }) => targetId === block.targetId) === i,
      }
    }),
  )
</script>

<section aria-labelledby="{uid}-title">
  <h2 id="{uid}-title">Copy to the ASIAIR</h2>
  <ExposureFields {subSec} {dropC} {dropNote} {onsubsec} {ondrop} />
  {@render forecast?.()}
  <p class="muted">
    Frame counts allow {tenth(allowances.setupMin)} minutes of setup for each turn,
    {allowances.gapSec === null
      ? `${Math.round(100 * OVERHEAD)}%`
      : `${tenth(allowances.gapSec)} seconds after each frame`} for dithering and downloads, and a
    {tenth(options.rig.refocusMin)}-minute refocus for each {rig.refocusEveryC} °C of drop.
    <a href="#setup">Horizon</a> shows which of these were measured.
  </p>
  <p><CopyButton text={planText} label="Copy plan" /></p>

  <h3>Checklist</h3>
  <p>
    {#if blocks[0] && from && blocks[0].start <= from}
      Stop the ASIAIR’s old plan and start this one now. Its counts run from {clock(from)}, the site’s time.
      If it is much later than that, replan again on Next up first.
    {:else if blocks[0]}
      Start the ASIAIR plan at {clock(blocks[0].start)}, the site’s time.
    {/if}
    Pasting brings names and positions only, so set the rest for each line.
  </p>
  <ol>
    {#each lines as { block, target, frames, framesAfresh, filter, angle, wait, freeFrom, first }, i (+block.start)}
      <li>
        {#if wait && freeFrom}
          <div class="wait">
            <p>
              Nothing is planned from {clock(freeFrom)} to {clock(block.start)}, and the frame counts don’t cover that
              wait. If your ASIAIR lets you delay a target, delay this one by {wait} minutes ({wait * 60} seconds).
            </p>
            <p>
              If it doesn’t, end the plan before this line: leave out this line and those after it. When that plan ends,
              start a new one for them at {clock(block.start)}.
            </p>
            <p>
              <CopyButton
                text={toAsiairPlan(blocks.slice(i), targets)}
                label="Copy plan from {clock(block.start)}"
              />
            </p>
          </div>
        {/if}
        <strong>{target?.names[0] ?? block.targetId}</strong>
        <span class="muted">from {clock(block.start)}</span>
        <p>Filter: {filter}</p>
        <p>Exposure: {subSec} s × {frames} {frames === 1 ? 'frame' : 'frames'}</p>
        {#if framesAfresh < frames}
          <p class="muted">
            This turn had begun, so the count leaves out setup already done. If it has to be set up now, take
            {framesAfresh}.
          </p>
        {/if}
        <p>Camera angle: {angle}</p>
        {#if first && target}
          <p>
            <CopyButton
              text={toCoordinates(target)}
              label="Copy coordinates"
              name="Copy coordinates for {target.names[0]}"
            />
          </p>
        {/if}
      </li>
    {/each}
  </ol>
  <p class="muted">Works with the ASIAIR app. ZWO didn’t make or endorse ZenithQueue.</p>
</section>

<style>
  ol {
    padding-left: 1.5em;
  }
  li {
    padding: 8px 0;
    border-bottom: 1px solid var(--line);
  }
  li p {
    margin: 4px 0 0;
  }
  .wait {
    margin-bottom: 8px;
    color: var(--accent);
  }
</style>
