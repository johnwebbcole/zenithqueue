<script>
  import { toAsiairPlan } from '../core/asiair.js'
  import { NOTHING, goalRows, stretchRows, totalRow } from '../core/shotList.js'
  import { clockTime, nightName } from '../core/tonight.js'
  import CopyButton from './CopyButton.svelte'
  import ExposureFields from './ExposureFields.svelte'
  import ShotRows from './ShotRows.svelte'

  /**
   * A target's shot list for several nights: what they add up to, then each night, folded to a line
   * that has its times and frames.
   * @type {{
   *   target: import('../core/target.js').Target,
   *   list: import('../core/shotList.js').ShotList,
   *   text: string,
   *   nights: import('../core/shotList.js').ClearNight[],
   *   rig: import('../core/gear.js').Rig,
   *   tz: string,
   *   progress?: import('../core/score.js').Progress,
   *   ondrop: (dropC: number | undefined, date: string) => void,
   * }}
   *
   * `list` is made from `nights`, and `text` is what to copy of it.
   */
  const { target, list, text, nights, rig, tz, progress, ondrop } = $props()

  const cards = $derived(
    list.nights.map((shot, i) => ({
      shot,
      name: nightName(shot.date),
      times: shot.stretches.map(({ start, end }) => `${clockTime(start, tz)} to ${clockTime(end, tz)}`).join(' and '),
      planText: toAsiairPlan(shot.stretches.map(() => ({ targetId: target.id })), [target]),
      dropC: nights[i]?.dropC ?? 0,
      dropNote: nights[i]?.dropNote,
      moonMinutes: nights[i]?.moonMinutes ?? 0,
    })),
  )
  /** The first night there is something to shoot, which starts open. */
  const first = $derived(list.nights.find(({ why }) => !why)?.date)
  /** The nights opened or folded by hand, kept here since a new count of frames draws them again. @type {Record<string, boolean>} */
  const opened = $state({})
  const isOpen = (/** @type {string} */ date) => opened[date] ?? date === first

  /** Fold or open one at once. The browser would do it too, but say so only later. */
  function fold(/** @type {MouseEvent} */ event, /** @type {string} */ date) {
    event.preventDefault()
    opened[date] = !isOpen(date)
  }
</script>

{#if list.frames}
  <p class="muted">{list.nights.length} ticked {list.nights.length === 1 ? 'night' : 'nights'} with the {rig.name}, in the site’s time.</p>
  <div><CopyButton {text} label="Copy shot list" /></div>
{/if}
<ShotRows rows={[totalRow(list), ...goalRows(list, progress)]} />
{#if list.frames}
  <p class="muted">
    The ASIAIR plans one night at a time, and takes only the name and position from a paste. Set the rest from here.
  </p>
{/if}

{#each cards as { shot, name, times, planText, dropC, dropNote, moonMinutes } (shot.date)}
  {#if shot.why}
    <div class="none">
      <strong>{name}</strong>
      <span class="muted">{NOTHING[shot.why]}{moonMinutes ? `. The moon takes ${moonMinutes} minutes` : ''}</span>
    </div>
  {:else}
    <!-- The browser opens one itself when a search of the page finds words in it. -->
    <details open={isOpen(shot.date)} ontoggle={(event) => (opened[shot.date] = event.currentTarget.open)}>
      <summary onclick={(event) => fold(event, shot.date)}>
        <strong>{name}</strong>
        <span>{times}</span>
        <span class="muted">{shot.stretches[0]?.filter.name}, {shot.frames} frames</span>
      </summary>
      <CopyButton text={planText} label="Copy for the ASIAIR" name="Copy for the ASIAIR, {name}" />
      {#each shot.stretches as stretch, i (+stretch.start)}
        {#if shot.stretches.length > 1}<h4>Stretch {i + 1} of {shot.stretches.length}</h4>{/if}
        <ShotRows rows={stretchRows(stretch, { tz, minAltDeg: rig.minAltDeg })} />
      {/each}
      {#if shot.stretches.length > 1}
        <p class="muted">
          The ASIAIR goes straight on when a line’s frames are done. If it lets you delay a line, delay the next by the
          wait given. If not, make each stretch a plan of its own.
        </p>
      {/if}
      <div class="drop"><ExposureFields {dropC} {dropNote} ondrop={(drop) => ondrop(drop, shot.date)} /></div>
    </details>
  {/if}
{/each}

<style>
  details,
  .none {
    padding: 4px 0;
    border-bottom: 1px solid var(--line);
  }
  summary {
    display: grid;
    /* The arrow would go with the grid, so it is drawn beside the name. */
    grid-template-columns: 1fr auto;
    gap: 0 12px;
    min-height: 44px;
    padding: 6px 0;
    cursor: pointer;
    font-variant-numeric: tabular-nums;
  }
  summary::after {
    content: '▸';
    grid-area: 1 / 2;
    color: var(--accent);
    font-size: 1.5rem;
    line-height: 1;
  }
  details[open] summary::after {
    content: '▾';
  }
  summary > * {
    grid-column: 1;
  }
  .none {
    display: grid;
    padding: 10px 0;
  }
  h4 {
    margin: 16px 0 4px;
    font-size: 1rem;
  }
  .drop {
    margin: 12px 0;
  }
</style>
