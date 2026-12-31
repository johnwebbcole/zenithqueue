<script>
  import { altitudeCurve, turnDirections } from '../core/altitudeChart.js'
  import { monthsFor } from '../core/months.js'
  import { meridianCrossing, nightOf } from '../core/sky.js'
  import { MARGIN_DEG, MIN_WINDOW_MINUTES, clockTime, eveningName, nightName, targetNight } from '../core/tonight.js'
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
   *   evenings?: import('../core/nights.js').Evening[],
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
   *   dropFor?: (date: string) => import('../core/forecast.js').Drop,
   *   forecast?: import('svelte').Snippet,
   *   skyFor?: (night: import('../core/sky.js').Night) => import('../core/forecast.js').SkyRows | null,
   *   onchart?: (night: import('../core/sky.js').Night | null) => void,
   *   allowances?: import('../core/overhead.js').Allowances,
   *   onsubsec?: (subSec: number) => void,
   *   ondrop?: (dropC: number | undefined, date: string) => void,
   * }}
   *
   * `evenings` is given for a run of several nights, of which `date` is the first. `back` is where the
   * page was opened from, and `controls` change the night and the scope.
   * `skyFor` gives the forecast to show under the chart, and `onchart` is told which night that is, or
   * null once it is gone.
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
    evenings,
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
    dropFor = () => ({ dropC: 0, dropNote: '' }),
    forecast,
    skyFor,
    onchart,
    allowances,
    onsubsec,
    ondrop,
  } = $props()

  const target = $derived(targets().find((t) => t.id === id))
  const ticked = $derived(evenings?.filter((evening) => evening.ticked).map((evening) => evening.date) ?? [])
  /** A filter to use in place of the best one. Another target starts on its own best again. */
  let chosenFilter = $derived.by(() => {
    void id
    return /** @type {string | null} */ (null)
  })
  const filter = $derived(rig.filters.includes(chosenFilter ?? '') ? filters.find((f) => f.id === chosenFilter) : undefined)
  /** The target through one night, and what its shot list needs of that. */
  function look(/** @type {string} */ on) {
    const night = on ? nightOf(on, site) : null
    const view = target && night ? targetNight(target, { site, trees, rig, filters, night, chosen: filter }) : null
    return { on, night, view, crossing: target && night ? meridianCrossing(target, site, night) : null }
  }
  // Apart from the drop, so that changing that works nothing out again.
  const looks = $derived((evenings ? ticked : [date]).map(look))
  const shots = $derived(
    looks.map((seen) => ({
      date: seen.on,
      night: seen.night,
      filter: seen.view?.filter,
      windows: seen.view?.windows ?? [],
      crossing: seen.crossing,
      ...dropFor(seen.on),
      moonMinutes: seen.view?.moonMinutes,
    })),
  )
  /** The night picked for the chart, of several. */
  let picked = $state('')
  /** The night on the chart: the one picked, else the first there is something to shoot, else the first. */
  const shown = $derived(
    looks.find(({ on }) => on === picked) ??
      looks.find((seen) => seen.view?.windows.some(({ minutes }) => minutes >= MIN_WINDOW_MINUTES)) ??
      looks[0] ??
      look(date),
  )
  const { on: charted, night, view } = $derived(shown)
  const curve = $derived(view ? altitudeCurve(view.track, trees, view.limits) : [])
  // The year and month of the evening, so a date change within a year works nothing out again.
  const year = $derived(Number(charted.slice(0, 4)))
  const month = $derived(Number(charted.slice(5, 7)))
  const months = $derived(
    target && year
      ? monthsFor(target, { site, trees, limits: { minAltDeg: rig.minAltDeg, marginDeg: MARGIN_DEG }, year })
      : null,
  )

  const evening = $derived(charted ? eveningName(charted) : '')

  $effect(() => {
    onchart?.(view ? night : null)
    return () => onchart?.(null)
  })
</script>

<p><a href={back.href}>Back to {back.label}</a></p>

{#if !target}
  <h1>Unknown target</h1>
  <p>There is no target called “{id}” in the list.</p>
{:else}
  <h1>{target.names[0]}</h1>
  {@render controls?.()}
  {#if ticked.length > 1}
    <label class="charted">
      Show the night of
      <select value={charted} onchange={(event) => (picked = event.currentTarget.value)}>
        {#each ticked as on (on)}
          <option value={on}>{nightName(on)}</option>
        {/each}
      </select>
    </label>
  {/if}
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
      sky={skyFor?.(night)}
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
      <WindowList windows={view.windows} tz={site.tz} directions={(window) => turnDirections(target, site, window)} />
      {#if view.windows.every((w) => w.minutes < MIN_WINDOW_MINUTES)}
        <p>No stretch reaches {MIN_WINDOW_MINUTES} minutes, so Targets leaves it out.</p>
      {/if}
    {/if}
  {/if}
  {#if date}
    <ShootThis
      {target}
      nights={shots}
      several={!!evenings}
      {rig}
      {filters}
      tz={site.tz}
      {subSec}
      {allowances}
      angle={chosen}
      {progress}
      onfilter={(filterId) => (chosenFilter = filterId)}
      {onsubsec}
      {ondrop}
      {forecast}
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

<style>
  .charted {
    display: grid;
    justify-items: start;
    margin: 16px 0;
  }
  select {
    min-height: 44px;
    padding: 8px 12px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--bg);
    color: var(--text);
    font: inherit;
  }
</style>
