<script>
  import { altitudeLayout, directionMarks, hourAxis } from '../core/altitudeChart.js'
  import { targetMarks } from '../core/chartKey.js'
  import { clockTime } from '../core/tonight.js'
  import ChartKey from './ChartKey.svelte'
  import SkyRows from './SkyRows.svelte'

  /**
   * @type {{
   *   curve: import('../core/altitudeChart.js').CurvePoint[],
   *   windows: import('../core/sky.js').ClearWindow[],
   *   night: import('../core/sky.js').Night,
   *   tz: string,
   *   limits: { minAltDeg: number, marginDeg: number },
   *   name: string,
   *   sky?: import('../core/forecast.js').SkyRows | null,
   * }}
   *
   * `sky` is the forecast for the night, or null with none held.
   */
  const { curve, windows, night, tz, limits, name, sky = null } = $props()

  const uid = $props.id()

  // Drawn at the size it is shown, so the labels stay readable on a phone.
  let width = $state(358)

  const layout = $derived(altitudeLayout(width))
  const viewWidth = $derived(layout.viewWidth)
  const { left, right } = $derived(layout)
  /** The height of the row of compass letters along the top. */
  const COMPASS = 16
  // Room above 90° for the start and end times, out of the curve's way.
  const top = $derived(COMPASS + (windows.length ? 62 : 8))
  const bottom = $derived(top + 220)
  /** A clear stretch narrower than this has its times outside it. */
  const narrow = 30

  const x = (/** @type {Date} */ time) =>
    left + ((+time - +night.start) / (+night.end - +night.start)) * layout.plotWidth
  const y = (/** @type {number} */ alt) => bottom - (alt / 90) * (bottom - top)

  const line = (/** @type {typeof curve} */ points, /** @type {(p: (typeof curve)[number]) => number} */ alt) =>
    points.map((p) => `${x(p.time).toFixed(1)},${y(alt(p)).toFixed(1)}`).join(' ')

  const trees = $derived.by(() => {
    const first = curve[0]
    const last = curve.at(-1)
    if (!first || !last) return ''
    return `${x(first.time)},${bottom} ${line(curve, (p) => p.treeAlt)} ${x(last.time)},${bottom}`
  })

  const stretches = $derived(
    windows.map(({ start, end }) => {
      const points = curve.filter((p) => p.time >= start && p.time <= end)
      const inside = x(end) - x(start) >= narrow
      return {
        start,
        end,
        points: line(points, (p) => p.alt),
        startLabel: x(start) + (inside ? 12 : -4),
        endLabel: x(end) + (inside ? -4 : 12),
      }
    }),
  )

  const axis = $derived(hourAxis(night, tz, layout.plotWidth))
  const compass = $derived(directionMarks(curve, night, layout.plotWidth))
  const anchors = /** @type {const} */ ({ dark: 'start', hour: 'middle', dawn: 'end' })
</script>

<div bind:clientWidth={width}>
  <svg
    viewBox="0 0 {viewWidth} {bottom + 22}"
    role="img"
    aria-label="Altitude of {name} from dark to dawn, against the trees in its direction"
  >
    <clipPath id="{uid}-plot"><rect x={left} y={top} width={layout.plotWidth} height={bottom - top} /></clipPath>

    {#each stretches as { start, end } (+start)}
      <rect
        x={x(start)}
        y={COMPASS}
        width={Math.max(2, x(end) - x(start))}
        height={bottom - COMPASS}
        class="mark-clear-band"
      />
    {/each}

    {#each compass.filter(({ fits }) => fits) as { letters, start, at } (+start)}
      <text x={left + at * layout.plotWidth} y="11" text-anchor="middle" class="compass">{letters}</text>
    {/each}

    {#each [0, 30, 60, 90] as alt (alt)}
      <line x1={left} x2={viewWidth - right} y1={y(alt)} y2={y(alt)} class="grid" />
      <text x={left - 6} y={y(alt) + 4} text-anchor="end">{alt}°</text>
    {/each}
    {#each axis as { time, kind, label, fits } (+time)}
      <line x1={x(time)} x2={x(time)} y1={bottom} y2={bottom + 4} class="grid" />
      {#if fits}<text x={x(time)} y={bottom + 17} text-anchor={anchors[kind]} class="axis">{label}</text>{/if}
    {/each}

    <g clip-path="url(#{uid}-plot)">
      <polygon points={trees} class="trees" />
      <polyline points={line(curve, (p) => p.treeAlt + limits.marginDeg)} class="mark-margin" />
      <line x1={left} x2={viewWidth - right} y1={y(limits.minAltDeg)} y2={y(limits.minAltDeg)} class="mark-floor" />
      {#each stretches as { start, points } (+start)}
        <polyline {points} class="mark-clear mark-pale" />
      {/each}
      <polyline points={line(curve, (p) => p.alt)} class="mark-target" />
    </g>

    {#each stretches as { start, end, startLabel, endLabel } (+start)}
      <line x1={x(start)} x2={x(start)} y1={COMPASS} y2={bottom} class="edge" />
      <line x1={x(end)} x2={x(end)} y1={COMPASS} y2={bottom} class="edge" />
      <text transform="translate({startLabel} {COMPASS + 4}) rotate(-90)" text-anchor="end" class="time">
        {clockTime(start, tz)}
      </text>
      <text transform="translate({endLabel} {COMPASS + 4}) rotate(-90)" text-anchor="end" class="time">
        {clockTime(end, tz)}
      </text>
    {/each}
  </svg>
  {#if sky}
    <div style="padding: 0 {right}px 0 {left}px">
      <SkyRows rows={sky.rows} width={layout.plotWidth} />
      <p class="note muted">{sky.note}</p>
    </div>
  {/if}
</div>

<ChartKey marks={targetMarks({ name, ...limits })} />

<style>
  polyline {
    fill: none;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .note {
    margin: 4px 0 12px;
    font-size: 0.8rem;
  }
  .edge {
    stroke: var(--accent);
    stroke-width: 1;
    opacity: 0.6;
  }
  svg .time {
    fill: var(--text);
  }
  /* The size of Tonight's time axes, which the labels' room is worked out for. */
  svg .axis,
  svg .compass {
    font-size: 11px;
  }
  svg .compass {
    fill: var(--text);
  }
</style>
