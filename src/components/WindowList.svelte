<script>
  import { clockTime } from '../core/tonight.js'

  /** @type {{ windows: import('../core/sky.js').ClearWindow[], tz: string }} */
  const { windows, tz } = $props()

  /** @type {Record<import('../core/sky.js').EndReason, string>} */
  const reasons = { trees: 'trees', low: 'too low', dawn: 'dawn', moon: 'moon' }
</script>

<ul>
  {#each windows as { start, end, endsBecause } (+start)}
    <li>{clockTime(start, tz)} to {clockTime(end, tz)} <span class="muted">ends: {reasons[endsBecause]}</span></li>
  {/each}
</ul>

<style>
  ul {
    margin: 6px 0 0;
    padding: 0;
    list-style: none;
  }
</style>
