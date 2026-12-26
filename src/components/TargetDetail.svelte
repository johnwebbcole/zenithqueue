<script>
  import { altitudeCurve } from '../core/altitudeChart.js'
  import { nightOf } from '../core/sky.js'
  import { MIN_WINDOW_MINUTES, clockTime, targetNight } from '../core/tonight.js'
  import { FILTERS } from '../data/gear.js'
  import { targets } from '../previews.svelte.js'
  import AltitudeChart from './AltitudeChart.svelte'
  import TargetKind from './TargetKind.svelte'
  import WindowList from './WindowList.svelte'

  /**
   * @type {{
   *   id: string,
   *   site: import('../core/sky.js').Site,
   *   trees: import('../core/horizon.js').HorizonPoint[],
   *   rig: import('../core/gear.js').Rig,
   *   date: string,
   * }}
   */
  const { id, site, trees, rig, date } = $props()

  const target = $derived(targets().find((t) => t.id === id))
  const night = $derived(date ? nightOf(date, site) : null)
  const view = $derived(target && night ? targetNight(target, { site, trees, rig, filters: FILTERS, night }) : null)
  const curve = $derived(view ? altitudeCurve(view.track, trees, view.limits) : [])

  const evening = $derived(
    date ? new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date)) : '',
  )
</script>

<p><a href="#targets">Back to Targets</a></p>

{#if !target}
  <h1>Unknown target</h1>
  <p>There is no target called “{id}” in the list.</p>
{:else}
  <h1>{target.names[0]}</h1>
  {#if !date}
    <p>Choose a date on Targets.</p>
  {:else if !night || !view}
    <p>It never gets fully dark at {site.name} on that date, so there is nothing to draw.</p>
  {:else}
    <TargetKind {target} mosaic={view.mosaic} />
    <p>
      Evening of {evening} with the {rig.name}. Dark from {clockTime(night.start, site.tz)} to dawn at
      {clockTime(night.end, site.tz)}, {site.name} time.
    </p>
    {#if view.filter}
      <p>Filter: {view.filter.name}</p>
    {:else}
      <p>No filter in this scope's wheel suits it.</p>
    {/if}
    <AltitudeChart
      {curve}
      windows={view.windows}
      {night}
      tz={site.tz}
      limits={view.limits}
      name={target.names[0] ?? id}
    />
    {#if curve.every((p) => p.alt < 0)}
      <p>It stays below the horizon all night.</p>
    {/if}
    {#if view.moonMinutes}
      <p>The moon takes {view.moonMinutes} minutes of its clear time.</p>
    {/if}
    {#if !view.windows.length}
      {#if view.filter && !view.moonMinutes}<p>It is never clear on that night.</p>{/if}
    {:else}
      <WindowList windows={view.windows} tz={site.tz} />
      {#if view.windows.every((w) => w.minutes < MIN_WINDOW_MINUTES)}
        <p>No stretch reaches {MIN_WINDOW_MINUTES} minutes, so Targets leaves it out.</p>
      {/if}
    {/if}
  {/if}
{/if}
