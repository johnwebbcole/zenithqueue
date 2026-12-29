<script>
  import { MIN_WINDOW_MINUTES } from '../core/tonight.js'

  /**
   * The year at a glance: a bar for each month, as tall as its longest clear window.
   * @type {{ months: import('../core/months.js').MonthTime[], current: number }}
   */
  const { months, current } = $props()

  const NAMES = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ]

  const longest = $derived(Math.max(1, ...months.map(({ minutes }) => minutes ?? 0)))
  const hours = (/** @type {number} */ minutes) => String(Math.round(minutes / 6) / 10)
  const said = (/** @type {number | null} */ minutes) =>
    minutes === null ? 'never fully dark' : `${hours(minutes)} hours clear`
</script>

<section>
  <h2 id="best-months" tabindex="-1">Best months</h2>
  <ol>
    {#each months as { month, minutes } (month)}
      <li class={{ current: month === current, enough: (minutes ?? 0) >= MIN_WINDOW_MINUTES }}>
        <span class="track" aria-hidden="true">
          <span style:height="{(100 * (minutes ?? 0)) / longest}%"></span>
        </span>
        <span aria-hidden="true">{minutes === null ? '–' : hours(minutes)}</span>
        <span aria-hidden="true">{NAMES[month - 1]?.[0]}</span>
        <span class="said">{NAMES[month - 1]}: {said(minutes)}</span>
      </li>
    {/each}
  </ol>
  <p class="muted">
    Hours in the longest clear stretch on the night of the 15th, above your trees, moon aside. Orange months reach {MIN_WINDOW_MINUTES}
    minutes.
    {#if months.some(({ minutes }) => minutes === null)}A dash means it never gets fully dark.{/if}
  </p>
</section>

<style>
  ol {
    display: grid;
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: 2px;
    max-width: 520px;
    margin: 0;
    padding: 0;
    list-style: none;
    text-align: center;
    font-size: 0.75rem;
    font-variant-numeric: tabular-nums;
  }
  li {
    position: relative;
    display: flex;
    flex-direction: column;
    border-bottom: 2px solid transparent;
  }
  .current {
    border-color: var(--text);
  }
  .track {
    display: flex;
    align-items: flex-end;
    height: 64px;
    border-bottom: 1px solid var(--line);
  }
  .track span {
    width: 100%;
    background: var(--muted);
  }
  .enough .track span {
    background: var(--accent);
  }
  .said {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
