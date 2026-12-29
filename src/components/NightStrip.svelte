<script>
  import { hoursText } from '../core/progress.js'
  import { nightName } from '../core/tonight.js'

  /**
   * A cell for each night of a run, with the target's clear hours on it. One not ticked says so.
   * @type {{ nights: import('../core/nights.js').RunTarget['nights'] }}
   */
  const { nights } = $props()

  /** @returns {string} such as Tu 5, short enough for seven across a card */
  const dayOf = (/** @type {string} */ date) => `${nightName(date).slice(0, 2)} ${Number(date.slice(8))}`
</script>

<ul>
  {#each nights as { date, minutes } (date)}
    <li class={{ clear: minutes, off: minutes === null }}>
      <span class="day">{dayOf(date)}</span>
      {minutes === null ? 'off' : hoursText(minutes / 60)}
    </li>
  {/each}
</ul>

<style>
  ul {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 3px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    padding: 2px 0;
    border: 1px solid var(--line);
    border-radius: 4px;
    color: var(--muted);
    font-size: 0.75rem;
    line-height: 1.3;
    text-align: center;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .clear {
    border-color: var(--accent);
    color: var(--text);
  }
  .off {
    border-style: dashed;
  }
  .day {
    display: block;
    color: var(--muted);
    font-size: 0.6875rem;
  }
</style>
