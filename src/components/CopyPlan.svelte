<script>
  import { toAsiairPlan, toCoordinates } from '../core/asiair.js'
  import { OVERHEAD, shotsFor } from '../core/frames.js'
  import { SWITCH_MINUTES } from '../core/planner.js'
  import { isDropC, isSubSec } from '../core/settings.js'
  import { clockTime } from '../core/tonight.js'
  import { FILTERS } from '../data/gear.js'

  /**
   * A night's plan for the ASIAIR: the text to paste, and a checklist of what paste can't carry.
   * @type {{
   *   blocks: import('../core/planner.js').Block[],
   *   targets: import('../core/target.js').Target[],
   *   rig: import('../core/gear.js').Rig,
   *   tz: string,
   *   subSec: number,
   *   dropC: number,
   *   onsubsec: (subSec: number) => void,
   *   ondrop: (dropC: number) => void,
   * }}
   */
  const { blocks, targets, rig, tz, subSec, dropC, onsubsec, ondrop } = $props()

  const uid = $props.id()
  const clock = (/** @type {Date} */ time) => clockTime(time, tz)

  const planText = $derived(toAsiairPlan(blocks, targets))
  const shots = $derived(shotsFor(blocks, { subSec, dropC, rig, setupMin: SWITCH_MINUTES, overhead: OVERHEAD }))
  const lines = $derived(
    blocks.map((block, i) => {
      const target = targets.find(({ id }) => id === block.targetId)
      const before = blocks[i - 1]
      return {
        block,
        target,
        frames: shots[i]?.frames ?? 0,
        filter: FILTERS.find(({ id }) => id === block.filter)?.name ?? block.filter,
        wait: before && block.start > before.end ? before.end : null,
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
    Frame counts allow {SWITCH_MINUTES} minutes of setup for each turn, {Math.round(100 * OVERHEAD)}% for dithering
    and downloads, and a {rig.refocusMin}-minute refocus for each {rig.refocusEveryC} °C of drop.
  </p>
  <p>{@render copier('plan', planText, 'Copy plan', 'Copy plan')}</p>

  <h3>Checklist</h3>
  <p>
    {#if blocks[0]}Start the ASIAIR plan at {clock(blocks[0].start)}, the site’s time.{/if}
    Pasting brings names and positions only, so set the rest for each line.
  </p>
  <ol>
    {#each lines as { block, target, frames, filter, wait, first } (+block.start)}
      <li>
        {#if wait}
          <p class="wait">
            Nothing is planned from {clock(wait)} to {clock(block.start)}. The frame counts don’t cover that wait, so
            don’t let this one start before {clock(block.start)}.
          </p>
        {/if}
        <strong>{target?.names[0] ?? block.targetId}</strong>
        <span class="muted">from {clock(block.start)}</span>
        <p>Filter: {filter}</p>
        <p>Exposure: {subSec} s × {frames} {frames === 1 ? 'frame' : 'frames'}</p>
        <p>
          Camera angle: {target?.angleDeg === undefined
            ? 'not listed'
            : `long side at ${target.angleDeg}°, north through east`}
        </p>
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
