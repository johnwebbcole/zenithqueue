<script>
  import { toAsiairPlan, toCoordinates } from '../core/asiair.js'
  import { OVERHEAD, shotsFor, waitMinutes } from '../core/frames.js'
  import { suggestedAngle } from '../core/framing.js'
  import { frameArcmin } from '../core/gear.js'
  import { GUESSES, overheadShare } from '../core/overhead.js'
  import { isDropC, isSubSec } from '../core/settings.js'
  import { clockTime } from '../core/tonight.js'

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
   *   onsubsec: (subSec: number) => void,
   *   ondrop: (dropC: number) => void,
   *   angleFor?: (targetId: string) => number | undefined,
   *   from?: Date | null,
   *   allowances?: import('../core/overhead.js').Allowances,
   * }}
   *
   * `angleFor` gives the camera angle saved for a target with this scope. `from` is when the night
   * was replanned, if it was: a turn already under way is counted from then.
   */
  const {
    blocks: turns,
    targets,
    rig,
    filters,
    tz,
    subSec,
    dropC,
    onsubsec,
    ondrop,
    angleFor = () => undefined,
    from = null,
    allowances = GUESSES,
  } = $props()

  const uid = $props.id()
  const clock = (/** @type {Date} */ time) => clockTime(time, tz)

  /** @param {import('../core/target.js').Target | undefined} target */
  function cameraAngle(target) {
    if (!target) return 'not listed'
    const saved = angleFor(target.id)
    if (saved !== undefined) return `${saved}°, as you set it (top of the frame, north through east)`
    const fits = suggestedAngle(target, frameArcmin(rig))
    if (fits === null) return 'not listed'
    return `${Math.round(fits) % 180}°, to fit the long side at ${target.angleDeg}°, north through east`
  }

  const blocks = $derived(turns.map((block) => (from && block.start < from ? { ...block, start: from } : block)))
  const planText = $derived(toAsiairPlan(blocks, targets))
  const refocusMin = $derived(allowances.refocusMin ?? rig.refocusMin)
  const options = $derived({
    subSec,
    dropC,
    rig: { ...rig, refocusMin },
    setupMin: allowances.setupMin,
    overhead: overheadShare(allowances.gapSec, subSec),
  })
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
        wait: waits[i] ?? 0,
        freeFrom: blocks[i - 1]?.end,
        first: blocks.findIndex(({ targetId }) => targetId === block.targetId) === i,
      }
    }),
  )

  /** @type {{ key: string, text: string, copied: boolean } | null} */
  let feedback = $state(null)
  let error = $state('')

  /**
   * @param {string} key  which button
   * @param {string} text
   */
  async function copy(key, text) {
    try {
      // A page that isn't served securely has no clipboard at all, which lands here too.
      await navigator.clipboard.writeText(text)
      feedback = { key, text, copied: true }
    } catch {
      feedback = { key, text, copied: false }
    }
  }

  /**
   * Keep what was typed when it makes sense, and put the last value back when it doesn't.
   * @param {Event & { currentTarget: HTMLInputElement }} event
   * @param {{ valid: (value: unknown) => boolean, value: number, save: (value: number) => void, hint: string }} field
   */
  function enter({ currentTarget: input }, { valid, value, save, hint }) {
    const typed = input.value.trim() === '' ? NaN : Number(input.value)
    if (valid(typed)) {
      error = ''
      save(typed)
    } else {
      error = hint
      input.value = String(value)
    }
  }

  /** @param {HTMLTextAreaElement} box */
  function selectAll(box) {
    box.focus()
    box.setSelectionRange(0, box.value.length)
  }
</script>

{#snippet copier(/** @type {string} */ key, /** @type {string} */ text, /** @type {string} */ label, /** @type {string} */ name)}
  <button type="button" class="button" aria-label={name} onclick={() => copy(key, text)}>{label}</button>
  <span role="status">
    {#if feedback?.key === key && feedback.text === text}
      {feedback.copied ? 'Copied' : 'Couldn’t copy. The text is selected below: copy it from there.'}
    {/if}
  </span>
  {#if feedback?.key === key && feedback.text === text && !feedback.copied}
    {#key feedback}
      <textarea readonly rows={text.split('\n').length + 1} aria-label="Text to copy" value={text} {@attach selectAll}
      ></textarea>
    {/key}
  {/if}
{/snippet}

<section aria-labelledby="{uid}-title">
  <h2 id="{uid}-title">Copy to the ASIAIR</h2>
  <div class="fields">
    <label>
      Exposure length, seconds
      <input
        type="number"
        inputmode="numeric"
        min="1"
        max="3600"
        value={subSec}
        onchange={(event) =>
          enter(event, { valid: isSubSec, value: subSec, save: onsubsec, hint: 'Enter 1 to 3600 seconds.' })}
      />
    </label>
    <label>
      Temperature drop overnight, °C
      <input
        type="number"
        inputmode="decimal"
        min="0"
        max="50"
        step="any"
        value={dropC}
        onchange={(event) =>
          enter(event, { valid: isDropC, value: dropC, save: ondrop, hint: 'Enter a drop of 0 to 50 °C.' })}
      />
    </label>
  </div>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  <p class="muted">
    Frame counts allow {tenth(allowances.setupMin)} minutes of setup for each turn,
    {allowances.gapSec === null
      ? `${Math.round(100 * OVERHEAD)}%`
      : `${tenth(allowances.gapSec)} seconds after each frame`} for dithering and downloads, and a
    {tenth(refocusMin)}-minute refocus for each {rig.refocusEveryC} °C of drop.
    <a href="#setup">Horizon</a> shows which of these were measured.
  </p>
  <p>{@render copier('plan', planText, 'Copy plan', 'Copy plan')}</p>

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
    {#each lines as { block, target, frames, framesAfresh, filter, wait, freeFrom, first }, i (+block.start)}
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
              {@render copier(
                `from-${+block.start}`,
                toAsiairPlan(blocks.slice(i), targets),
                `Copy plan from ${clock(block.start)}`,
                `Copy plan from ${clock(block.start)}`,
              )}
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
        <p>Camera angle: {cameraAngle(target)}</p>
        {#if first && target}
          <p>
            {@render copier(
              target.id,
              toCoordinates(target),
              'Copy coordinates',
              `Copy coordinates for ${target.names[0]}`,
            )}
          </p>
        {/if}
      </li>
    {/each}
  </ol>
  <p class="muted">Works with the ASIAIR app. ZWO didn’t make or endorse ZenithQueue.</p>
</section>

<style>
  .fields {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 12px 24px;
  }
  label {
    display: block;
  }
  input {
    display: block;
    width: 10rem;
    padding: 10px 12px;
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 6px;
  }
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
  textarea {
    display: block;
    width: 100%;
    margin-top: 8px;
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  .wait {
    margin-bottom: 8px;
    color: var(--accent);
  }
</style>
