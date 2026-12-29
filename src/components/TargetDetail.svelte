<script>
  import { altitudeCurve } from '../core/altitudeChart.js'
  import { monthsFor } from '../core/months.js'
  import { meridianCrossing, nightOf } from '../core/sky.js'
  import { MARGIN_DEG, MIN_WINDOW_MINUTES, clockTime, eveningName, targetNight } from '../core/tonight.js'
  import { targets } from '../previews.svelte.js'
  import AltitudeChart from './AltitudeChart.svelte'
  import CollectedHours from './CollectedHours.svelte'
  import MonthStrip from './MonthStrip.svelte'
  import ShootThis from './ShootThis.svelte'
  import TargetFraming from './TargetFraming.svelte'
  import TargetKind from './TargetKind.svelte'
  import WindowList from './WindowList.svelte'

  /**
   * @type {{
   *   id: string,
   *   site: import('../core/sky.js').Site,
   *   trees: import('../core/horizon.js').HorizonPoint[],
   *   rig: import('../core/gear.js').Rig,
   *   filters: import('../core/gear.js').Filter[],
   *   date: string,
   *   back?: { href: string, label: string },
   *   controls?: import('svelte').Snippet,
   *   pack?: import('../core/pack.js').Pack | null,
   *   sizes?: ReadonlyMap<string, number>,
   *   server?: import('../core/pack.js').ServerState,
   *   chosen?: number,
   *   onangle?: (angle: number | null) => void,
   *   byFilter?: Record<string, number>,
   *   imported?: boolean,
   *   goal?: number,
   *   ongoal?: (hours: number | null) => void,
   *   progress?: import('../core/score.js').Progress,
   *   subSec?: number,
   *   dropC?: number,
   *   allowances?: import('../core/overhead.js').Allowances,
   *   onsubsec?: (subSec: number) => void,
   *   ondrop?: (dropC: number) => void,
   * }}
   *
   * `back` is where the page was opened from, and `controls` change the night and the scope.
   * `pack` to `onangle` are passed to `TargetFraming`, `byFilter` to `ongoal` to `CollectedHours`, and the
   * rest to `ShootThis`.
   */
  const {
    id,
    site,
    trees,
    rig,
    filters,
    date,
    back = { href: '#targets', label: 'Targets' },
    controls,
    pack = null,
    sizes,
    server,
    chosen,
    onangle,
    byFilter,
    imported,
    goal,
    ongoal,
    progress,
    subSec,
    dropC,
    allowances,
    onsubsec,
    ondrop,
  } = $props()

  const target = $derived(targets().find((t) => t.id === id))
  const night = $derived(date ? nightOf(date, site) : null)
  /** A filter to use in place of the best one. Another target starts on its own best again. */
  let chosenFilter = $derived.by(() => {
    void id
    return /** @type {string | null} */ (null)
  })
  const filter = $derived(rig.filters.includes(chosenFilter ?? '') ? filters.find((f) => f.id === chosenFilter) : undefined)
  const view = $derived(
    target && night ? targetNight(target, { site, trees, rig, filters, night, chosen: filter }) : null,
  )
  const shot = $derived({
    date,
    night,
    filter: view?.filter,
    windows: view?.windows ?? [],
    crossing: target && night ? meridianCrossing(target, site, night) : null,
    dropC,
  })
  const curve = $derived(view ? altitudeCurve(view.track, trees, view.limits) : [])
  // The year and month of the evening, so a date change within a year works nothing out again.
  const year = $derived(Number(date.slice(0, 4)))
  const month = $derived(Number(date.slice(5, 7)))
  const months = $derived(
    target && year
      ? monthsFor(target, { site, trees, limits: { minAltDeg: rig.minAltDeg, marginDeg: MARGIN_DEG }, year })
      : null,
  )

  const evening = $derived(date ? eveningName(date) : '')
</script>

<p><a href={back.href}>Back to {back.label}</a></p>

{#if !target}
  <h1>Unknown target</h1>
  <p>There is no target called “{id}” in the list.</p>
{:else}
  <h1>{target.names[0]}</h1>
  {@render controls?.()}
  {#if !date}
    <p>Choose a date.</p>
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
  {#if date}
    <ShootThis
      {target}
      night={shot}
      {rig}
      {filters}
      tz={site.tz}
      moonMinutes={view?.moonMinutes}
      {subSec}
      {allowances}
      angle={chosen}
      {progress}
      onfilter={(filterId) => (chosenFilter = filterId)}
      {onsubsec}
      {ondrop}
    />
  {/if}
  {#key `${target.id} ${rig.id}`}
    <TargetFraming {target} {rig} {filters} {pack} {sizes} {server} {chosen} {onangle}>
      {#if months}<MonthStrip {months} current={month} />{/if}
    </TargetFraming>
  {/key}
  {#key target.id}
    <CollectedHours {filters} {byFilter} {imported} {goal} {ongoal} />
  {/key}
{/if}
