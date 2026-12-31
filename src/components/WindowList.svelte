<script>
  import { clockTime } from '../core/tonight.js'

  /**
   * @type {{
   *   windows: import('../core/sky.js').ClearWindow[],
   *   tz: string,
   *   directions?: (window: import('../core/sky.js').ClearWindow) => string,
   * }}
   *
   * `directions` says where the target is as a window starts and ends.
   */
  const { windows, tz, directions } = $props()

  /** @type {Record<import('../core/sky.js').EndReason, string>} */
  const reasons = { trees: 'trees', low: 'too low', dawn: 'dawn', moon: 'moon' }
</script>

<ul>
  {#each windows as window (+window.start)}
    <li>
      {clockTime(window.start, tz)} to {clockTime(window.end, tz)}
      <span class="muted">ends: {reasons[window.endsBecause]}</span>
      {#if directions}<div class="muted">{directions(window)}</div>{/if}
    </li>
  {/each}
</ul>

<style>
  ul {
    margin: 6px 0 0;
    padding: 0;
    list-style: none;
  }
</style>
