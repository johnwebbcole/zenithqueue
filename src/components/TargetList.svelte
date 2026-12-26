<script>
  import { nightOf } from '../core/sky.js'
  import { MIN_WINDOW_MINUTES, clearTargets, clockTime } from '../core/tonight.js'
  import { FILTERS } from '../data/gear.js'
  import { TARGETS } from '../data/targets.js'
  import TargetRow from './TargetRow.svelte'

  /**
   * @type {{
   *   site: import('../core/sky.js').Site,
   *   trees: import('../core/horizon.js').HorizonPoint[],
   *   rig: import('../core/gear.js').Rig,
   *   date: string,
   * }}
   */
  const { site, trees, rig, date } = $props()

  const night = $derived(date ? nightOf(date, site) : null)
  const rows = $derived(night ? clearTargets(TARGETS, { site, trees, rig, filters: FILTERS, night }) : [])
</script>

{#if !date}
  <p>Choose a date.</p>
{:else if !night}
  <p>It never gets fully dark at {site.name} on that date, so there is nothing to list.</p>
{:else if !rows.length}
  <p>Nothing is clear for {MIN_WINDOW_MINUTES} minutes in one stretch on that date, away from the trees and the moon.</p>
{:else}
  <p>
    {rows.length} {rows.length === 1 ? 'target' : 'targets'}, highest score first. Each bar runs from dark at
    {clockTime(night.start, site.tz)} to dawn at {clockTime(night.end, site.tz)}, {site.name} time.
  </p>
  <ul>
    {#each rows as row (row.target.id)}
      <TargetRow {row} {night} tz={site.tz} />
    {/each}
  </ul>
{/if}

<style>
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
