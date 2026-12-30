<script>
  import { altitudeCurve, clockTicks } from '../core/altitudeChart.js'
  import { timelineMarks } from '../core/chartKey.js'
  import { placeLabels } from '../core/chartLabels.js'
  import { flipsMidBlock } from '../core/planner.js'
  import { trackTarget } from '../core/sky.js'
  import { MARGIN_DEG, clockTime } from '../core/tonight.js'
  import { planRows } from '../core/tonightPlan.js'
  import ChartKey from './ChartKey.svelte'
  import WindowBar from './WindowBar.svelte'

  /**
   * One scope's night: a bar for each target in its plan. With `detail`, each target also gets a
   * chart of its altitude against the trees in its direction, with the moon's (D-11). The key above
   * them names each mark, unless `keyed` is false because the screen has one already.
   * @type {{
   *   plan: import('../core/tonightPlan.js').RigPlan,
   *   filters: import('../core/gear.js').Filter[],
   *   night: import('../core/sky.js').Night,
   *   tz: string,
   *   detail?: {
   *     site: import('../core/sky.js').Site,
   *     trees: import('../core/horizon.js').HorizonPoint[],
   *     moon: import('../core/tonightPlan.js').MoonNight,
   *   },
   *   keyed?: boolean,
   * }}
   */
  const { plan, filters, night, tz, detail, keyed = true } = $props()

  // The labels are placed in pixels, and the charts are stretched to fit.
  let width = $state(358)

  /** How tall a chart is, in pixels and in its own units, which run from 0° to 90°. */
  const height = 90

  const percent = (/** @type {Date} */ time) => (100 * (+time - +night.start)) / (+night.end - +night.start)
  const x = (/** @type {Date} */ time) => percent(time).toFixed(2)
  const y = (/** @type {number} */ alt) => (height - alt).toFixed(1)

  /**
   * @param {{ time: Date, alt: number }[]} points
   * @returns {string}
   */
  const line = (points) => points.map((p) => `${x(p.time)},${y(p.alt)}`).join(' ')

  const rows = $derived(
    planRows(plan).map((row) => {
      if (!detail) return { ...row, chart: null }
      const track = trackTarget(row.target, detail.site, night.start, night.end)
      const limits = { minAltDeg: plan.rig.minAltDeg, marginDeg: MARGIN_DEG }
      const curve = altitudeCurve(track, detail.trees, limits)
      const first = curve[0]?.time ?? night.start
      const last = curve.at(-1)?.time ?? night.end
      const across = (/** @type {{ time: Date, alt: number }[]} */ points) =>
        points.map((p) => ({ x: percent(p.time) / 100, alt: p.alt }))
      return {
        ...row,
        chart: {
          across: { curve: across(curve), moon: across(detail.moon.curve) },
          trees: `${x(first)},${height} ${line(curve.map((p) => ({ time: p.time, alt: p.treeAlt })))} ${x(last)},${height}`,
          curve: line(curve),
          planned: row.blocks.map(({ start, end }) => line(curve.filter((p) => p.time >= start && p.time <= end))),
        },
      }
    }),
  )

  /** The names to write on each chart, in the order of the rows. */
  const labels = $derived(
    rows.map(({ chart }) => {
      if (!chart) return []
      const floorDeg = plan.rig.minAltDeg
      const boxes = placeLabels({ width, height, floorDeg, ...chart.across })
      return [
        { name: 'floor', text: `${floorDeg}° lowest`, box: boxes.floor },
        { name: 'moon', text: 'Moon', box: boxes.moon },
      ].flatMap(({ box, ...label }) => (box ? [{ ...label, ...box }] : []))
    }),
  )
  const marks = $derived(
    timelineMarks({
      chart: detail && { minAltDeg: plan.rig.minAltDeg, moonUp: detail.moon.stretches.length > 0 },
      flips: plan.blocks.some(({ flipAt }) => flipAt),
    }),
  )

  const ticks = $derived(clockTicks(night, tz, 2).filter((tick) => percent(tick) > 4 && percent(tick) < 96))

  /** @type {Record<import('../core/planner.js').Block['endsBecause'], string>} */
  const reasons = { trees: 'trees', low: 'too low', dawn: 'dawn', moon: 'moon', 'better target': 'next target' }
  const filterName = (/** @type {string} */ id) => filters.find((filter) => filter.id === id)?.name ?? id
  const clock = (/** @type {Date} */ time) => clockTime(time, tz)
</script>

{#if detail}
  <p>Fully dark from {clock(night.start)} to dawn at {clock(night.end)}, {detail.site.name} time.</p>
  <p>
    {#if detail.moon.stretches.length}
      The moon, {Math.round(100 * detail.moon.lit)}% lit, is up
      {detail.moon.stretches.map(({ start, end }) => `from ${clock(start)} to ${clock(end)}`).join(' and ')}.
    {:else}
      The moon stays down all night.
    {/if}
  </p>
{/if}
{#if keyed}
  <ChartKey {marks} />
{/if}

<ol>
  {#each rows as row, index (row.target.id)}
    <li>
      {#if detail}
        <h3><a href="#targets/{row.target.id}">{row.target.names[0]}</a></h3>
      {:else}
        <h3>{row.target.names[0]}</h3>
      {/if}
      {#if row.mosaic}<p class="muted">Mosaic: larger than one frame</p>{/if}
      {#if detail && row.chart}
        <div class="chart" bind:clientWidth={width}>
          <svg
            viewBox="0 0 100 {height}"
            preserveAspectRatio="none"
            style="height: {height}px"
            role="img"
            aria-label="Altitude of {row.target.names[0]} and the moon, against the trees"
          >
            <polygon points={row.chart.trees} class="trees" />
            <line x1="0" x2="100" y1={y(plan.rig.minAltDeg)} y2={y(plan.rig.minAltDeg)} class="mark-floor" />
            <polyline points={line(detail.moon.curve)} class="mark-moon" />
            <polyline points={row.chart.curve} class="mark-target" />
            {#each row.chart.planned as points, i (i)}
              <polyline {points} class="mark-thick" />
            {/each}
          </svg>
          {#each labels[index] ?? [] as label (label.name)}
            <span
              class="chart-label {label.name}"
              aria-hidden="true"
              style="left: {label.left}px; top: {label.top}px; width: {label.width}px">{label.text}</span
            >
          {/each}
        </div>
      {/if}
      <WindowBar windows={row.windows} {night} planned={row.blocks} />
      {#each row.blocks as block (+block.start)}
        <p>
          {clock(block.start)} to {clock(block.end)}
          <span class="muted">{filterName(block.filter)}, ends: {reasons[block.endsBecause]}</span>
        </p>
        {#if block.flipAt}
          {#if flipsMidBlock(block)}
            <p><strong>Flips at {clock(block.flipAt)}, in the middle of a short turn</strong></p>
          {:else}
            <p>Flips at {clock(block.flipAt)}</p>
          {/if}
        {/if}
      {/each}
    </li>
  {/each}
</ol>
<div class="hours muted" aria-hidden="true">
  {#each ticks as tick (+tick)}
    <span style="left: {percent(tick)}%">{clock(tick).replace(':00', '')}</span>
  {/each}
</div>

<style>
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    padding: 8px 0;
    border-bottom: 1px solid var(--line);
  }
  h3 {
    margin: 0 0 4px;
    font-size: 1rem;
  }
  h3 a {
    display: inline-block;
    padding: 8px 0;
  }
  p {
    margin: 4px 0 0;
  }
  .chart {
    position: relative;
    margin-bottom: 4px;
  }
  .chart-label {
    position: absolute;
    font-size: 11px;
    line-height: 14px;
    text-align: center;
    white-space: nowrap;
    /* Readable over the trees. */
    text-shadow:
      0 0 2px var(--bg),
      0 0 2px var(--bg);
    pointer-events: none;
  }
  .chart-label.floor {
    color: var(--floor);
  }
  svg {
    overflow: hidden;
    background: rgb(255 255 255 / 3%);
  }
  polyline,
  line {
    fill: none;
    vector-effect: non-scaling-stroke;
  }
  .hours {
    position: relative;
    height: 1.5em;
    margin-bottom: 8px;
    font-size: 0.75rem;
  }
  .hours span {
    position: absolute;
    transform: translateX(-50%);
    white-space: nowrap;
  }
</style>
