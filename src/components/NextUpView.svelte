<script>
  import { directionNow } from '../core/altitudeChart.js'
  import { compassName } from '../core/horizon.js'
  import { duration } from '../core/nextUp.js'
  import { MIN_BLOCK_MINUTES } from '../core/planner.js'
  import { altAz } from '../core/sky.js'
  import { clockTime } from '../core/tonight.js'

  /** @typedef {import('../core/planner.js').Block} Block */

  /**
   * Next up, as read at the scope: big, one column, and every state said in words.
   * @type {{
   *   view: import('../core/nextUp.js').NextUp,
   *   now: Date,
   *   targets: (Pick<import('../core/target.js').Target, 'id' | 'names'> & Partial<import('../core/sky.js').SkyPosition>)[],
   *   site?: import('../core/sky.js').Site,
   *   filters: Pick<import('../core/gear.js').Filter, 'id' | 'name'>[],
   *   tz: string,
   *   minAltDeg: number,
   *   onpick: (targetId: string) => void,
   *   onundo: () => void,
   *   hit: { az: number, alt: number, raised: boolean } | null,
   *   resting: boolean,
   *   onhit: () => void,
   *   onunhit: () => void,
   *   replan: { from: Date, turns: import('../core/replan.js').ChangedTurn[], dropped: Block[], notKept: string | null } | null,
   *   canReplan: boolean,
   *   onreplan: () => void,
   *   oncopy: () => void,
   * }}
   *
   * With a `site`, the current target's direction and height at `now` are given.
   *
   * `replan` is the last Replan from now in force, and what it changed. Its `notKept` is a target
   * chosen by hand that it couldn't stay on. `oncopy` runs as the link to the new plan on Tonight is
   * followed.
   */
  const {
    view,
    now,
    targets,
    site,
    filters,
    tz,
    minAltDeg,
    onpick,
    onundo,
    hit,
    resting,
    onhit,
    onunhit,
    replan,
    canReplan,
    onreplan,
    oncopy,
  } = $props()

  const current = $derived(view.current)
  const next = $derived(view.next)

  const pointing = $derived.by(() => {
    const { ra, dec } = targets.find((target) => target.id === current?.targetId) ?? {}
    return site && ra !== undefined && dec !== undefined ? directionNow(altAz({ ra, dec }, site, now)) : null
  })

  const clock = (/** @type {Date} */ time) => clockTime(time, tz)
  const nameOf = (/** @type {string} */ id) => targets.find((target) => target.id === id)?.names[0] ?? id
  const filterOf = (/** @type {string} */ id) => filters.find((filter) => filter.id === id)?.name ?? id

  /** The turns of a replan that aren't over yet. */
  const turns = $derived(replan?.turns.filter(({ block }) => block.end > now) ?? [])
  const unchanged = $derived(!replan?.dropped.length && !!replan?.turns.every(({ change }) => change === 'same'))
  const span = (/** @type {Block} */ { start, end }, /** @type {Date} */ from) =>
    start > from ? `${clock(start)} to ${clock(end)}` : `until ${clock(end)}`

  /** What happens at the end of a turn, or of a clear window. */
  const ends = $derived({
    trees: 'Behind the trees',
    low: `Below ${minAltDeg}°`,
    dawn: 'Dawn',
    moon: 'The moon stops it',
    'better target': 'Switch targets',
  })
</script>

{#if view.phase === 'after'}
  <p class="state">Dawn has come. Nothing left tonight.</p>
{:else if view.phase === 'before'}
  {#if next}
    <p class="label">First target at {clock(next.start)}</p>
    <p class="name">{nameOf(next.targetId)}</p>
    <p class="time">in {duration(Math.floor((+next.start - +now) / 60_000))}</p>
    <p>{filterOf(next.filter)}</p>
  {:else}
    <p class="state">Nothing is planned tonight.</p>
  {/if}
{:else}
  <section aria-label="Current target">
    {#if current}
      <p class="label">{current.manual ? 'Now, chosen by hand' : 'Now'}</p>
      <p class="name" role="status">{nameOf(current.targetId)}</p>
      <p class="time">{duration(current.minutesLeft)} <span class="unit">left</span></p>
      <p>{ends[current.endsBecause]} at {clock(current.end)}</p>
      {#if pointing}<p>{pointing}</p>{/if}
      {#if current.flipAt}<p>Flips at {clock(current.flipAt)}</p>{/if}
      <p>{filterOf(current.filter)}</p>
      {#if current.manual}
        <p class="note">The ASIAIR still follows its plan. Change the target there too.</p>
      {/if}
    {:else if next}
      <p class="state">Nothing planned until {clock(next.start)}</p>
    {:else if view.replacements.length}
      <p class="state">Nothing more is planned tonight.</p>
    {:else}
      <p class="state">Nothing left tonight.</p>
    {/if}
    {#if view.picked}
      <button type="button" onclick={onundo}>Undo</button>
    {/if}
    <button type="button" class="hit" disabled={!current || resting} onclick={onhit}>Hit the trees</button>
    {#if hit?.raised}
      <p class="note" role="status">Trees raised to {Math.round(hit.alt)}° in the {compassName(hit.az)}</p>
      <button type="button" onclick={onunhit}>Undo</button>
    {:else if hit}
      <p class="note" role="status">The trees in the {compassName(hit.az)} were already that high. Nothing changed.</p>
    {/if}
    <button type="button" class="replan" disabled={!canReplan || resting} onclick={onreplan}>Replan from now</button>
    {#if next}
      <p class="then">Then {nameOf(next.targetId)} at {clock(next.start)}</p>
    {:else if current}
      <p class="then">Nothing planned after this.</p>
    {/if}
  </section>

  {#if replan}
    <section aria-labelledby="replanned">
      <h2 id="replanned">Replanned at {clock(replan.from)}</h2>
      <div role="status">
        {#if replan.notKept}
          <p>{nameOf(replan.notKept)}, chosen by hand, isn’t kept: it has too little clear time left.</p>
        {/if}
        {#if !replan.turns.length}
          <p>Nothing fits in the rest of the night.</p>
        {:else if unchanged && !replan.notKept}
          <p>The rest of the night stays as it was.</p>
        {/if}
      </div>
      {#if turns.length}
        <ol>
          {#each turns as { block, change, was } (+block.start)}
            <li>
              <strong>{nameOf(block.targetId)}</strong>
              <span>{span(block, now)}</span>
              {#if change === 'new'}
                <span>New</span>
              {:else if change === 'moved' && was}
                <span>Was {span(was, replan.from)}</span>
              {:else if !unchanged}
                <span>As before</span>
              {/if}
            </li>
          {/each}
        </ol>
      {/if}
      {#if replan.dropped.length}
        <p>No longer planned: {replan.dropped.map((block) => `${nameOf(block.targetId)}, ${span(block, replan.from)}`).join('; ')}</p>
      {/if}
      <p class="note">
        The ASIAIR still follows the plan you gave it.
        {#if replan.turns.length}<a href="#tonight" onclick={oncopy}>Copy this one on Tonight</a>{/if}
      </p>
      {#if !view.picked}
        <button type="button" onclick={onundo}>Undo replan</button>
      {/if}
    </section>
  {/if}

  {#if view.replacements.length}
    <h2>If you have to change</h2>
    <ul>
      {#each view.replacements as option (option.targetId)}
        <li>
          <button type="button" onclick={() => onpick(option.targetId)}>
            <strong>{nameOf(option.targetId)}</strong>
            <span>{duration(option.minutesLeft)} clear</span>
            <span>{option.endsBecause === 'trees' ? 'Trees' : ends[option.endsBecause]} at {clock(option.end)}</span>
            <span>{filterOf(option.filter)}</span>
          </button>
        </li>
      {/each}
    </ul>
  {:else if current || next}
    <p>No other target has {MIN_BLOCK_MINUTES} clear minutes left.</p>
  {/if}
{/if}

<style>
  p {
    margin: 4px 0;
    overflow-wrap: anywhere;
  }
  .label {
    color: var(--muted);
  }
  .name,
  .state {
    font-size: 2rem;
    font-weight: 700;
    line-height: 1.2;
  }
  .time {
    font-size: min(3.25rem, 12.5vw);
    font-weight: 700;
    line-height: 1.15;
    font-variant-numeric: tabular-nums;
  }
  .unit {
    font-size: 1.5rem;
  }
  .note {
    margin-top: 12px;
    padding: 8px 12px;
    border: 2px solid var(--accent);
    border-radius: 6px;
  }
  .then {
    margin-top: 16px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }
  h2 {
    font-size: 1.25rem;
    margin-top: 24px;
  }
  ul,
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    margin-bottom: 12px;
  }
  ol li {
    display: flex;
    flex-direction: column;
  }
  .note a {
    display: flex;
    align-items: center;
    min-height: 44px;
    color: inherit;
  }
  button {
    min-height: 56px;
    width: 100%;
    padding: 12px 16px;
    font: inherit;
    color: var(--text);
    text-align: left;
    background: var(--bg);
    border: 2px solid var(--accent);
    border-radius: 8px;
    cursor: pointer;
    touch-action: manipulation;
  }
  .hit {
    min-height: 72px;
    margin: 16px 0 4px;
    font-size: 1.4rem;
    font-weight: 700;
    text-align: center;
  }
  .replan {
    margin: 8px 0 4px;
    text-align: center;
  }
  button:disabled {
    color: var(--muted);
    border-color: var(--line);
    cursor: default;
  }
  li button {
    display: flex;
    flex-direction: column;
  }
  strong {
    font-size: 1.4rem;
    line-height: 1.3;
  }
</style>
