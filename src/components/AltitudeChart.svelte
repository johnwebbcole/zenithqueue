<script>
  import { altitudeLayout, clockTicks } from '../core/altitudeChart.js'
  import { clockTime } from '../core/tonight.js'

  /**
   * @type {{
   *   curve: import('../core/altitudeChart.js').CurvePoint[],
   *   windows: import('../core/sky.js').ClearWindow[],
   *   night: import('../core/sky.js').Night,
   *   tz: string,
   *   limits: { minAltDeg: number, marginDeg: number },
   *   name: string,
   * }}
   */
  const { curve, windows, night, tz, limits, name } = $props()

  const uid = $props.id()

  // Drawn at the size it is shown, so the labels stay readable on a phone.
  let width = $state(358)

  const layout = $derived(altitudeLayout(width))
  const viewWidth = $derived(layout.viewWidth)
  const { left, right } = $derived(layout)
  // Room above 90° for the start and end times, out of the curve's way.
  const top = $derived(windows.length ? 62 : 8)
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

  const ticks = $derived(clockTicks(night, tz, width < 600 ? 2 : 1))
  const hour = (/** @type {Date} */ time) => clockTime(time, tz).replace(':00', '')
</script>

<div bind:clientWidth={width}>
  <svg
    viewBox="0 0 {viewWidth} {bottom + 22}"
    role="img"
    aria-label="Altitude of {name} from dark to dawn, against the trees in its direction"
  >
    <clipPath id="{uid}-plot"><rect x={left} y={top} width={layout.plotWidth} height={bottom - top} /></clipPath>

    {#each stretches as { start, end } (+start)}
      <rect x={x(start)} y="0" width={Math.max(2, x(end) - x(start))} height={bottom} class="clear-band" />
    {/each}

    {#each [0, 30, 60, 90] as alt (alt)}
      <line x1={left} x2={viewWidth - right} y1={y(alt)} y2={y(alt)} class="grid" />
      <text x={left - 6} y={y(alt) + 4} text-anchor="end">{alt}°</text>
    {/each}
    {#each ticks as tick (+tick)}
      <line x1={x(tick)} x2={x(tick)} y1={bottom} y2={bottom + 4} class="grid" />
      <text x={x(tick)} y={bottom + 17} text-anchor="middle">{hour(tick)}</text>
    {/each}

    <g clip-path="url(#{uid}-plot)">
      <polygon points={trees} class="trees" />
      <polyline points={line(curve, (p) => p.treeAlt + limits.marginDeg)} class="margin" />
      <line x1={left} x2={viewWidth - right} y1={y(limits.minAltDeg)} y2={y(limits.minAltDeg)} class="floor" />
      <polyline points={line(curve, (p) => p.alt)} class="curve" />
      {#each stretches as { start, points } (+start)}
        <polyline {points} class="curve clear" />
      {/each}
    </g>

    {#each stretches as { start, end, startLabel, endLabel } (+start)}
      <line x1={x(start)} x2={x(start)} y1="0" y2={bottom} class="edge" />
      <line x1={x(end)} x2={x(end)} y1="0" y2={bottom} class="edge" />
      <text transform="translate({startLabel} 4) rotate(-90)" text-anchor="end" class="time">
        {clockTime(start, tz)}
      </text>
      <text transform="translate({endLabel} 4) rotate(-90)" text-anchor="end" class="time">{clockTime(end, tz)}</text>
    {/each}
  </svg>
</div>

<ul class="legend">
  <li><span class="key curve-key"></span>{name}</li>
  <li><span class="key clear-key"></span>Clear to shoot</li>
  <li><span class="key trees-key"></span>Trees in its direction</li>
  <li><span class="key margin-key"></span>{limits.marginDeg}° margin above the trees</li>
  <li><span class="key floor-key"></span>Lowest altitude, {limits.minAltDeg}°</li>
</ul>

<style>
  .clear-band {
    fill: var(--accent);
    opacity: 0.14;
  }
  polyline {
    fill: none;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .margin {
    stroke: var(--text);
    stroke-width: 1;
    stroke-dasharray: 4 3;
  }
  .floor {
    stroke: #7fb4ff;
    stroke-width: 1.5;
    stroke-dasharray: 10 4;
  }
  .curve {
    stroke: var(--muted);
    stroke-width: 2;
  }
  .curve.clear {
    stroke: var(--accent);
    stroke-width: 4;
  }
  .edge {
    stroke: var(--accent);
    stroke-width: 1;
    opacity: 0.6;
  }
  svg .time {
    fill: var(--text);
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    margin: 8px 0 16px;
    padding: 0;
    list-style: none;
    font-size: 0.85rem;
  }
  .legend li {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .key {
    width: 20px;
    height: 0;
  }
  .curve-key {
    border-top: 2px solid var(--muted);
  }
  .clear-key {
    height: 12px;
    border-top: 4px solid var(--accent);
    background: rgb(240 179 90 / 14%);
  }
  .trees-key {
    height: 12px;
    background: var(--trees);
  }
  .margin-key {
    border-top: 1px dashed var(--text);
  }
  .floor-key {
    border-top: 2px dashed #7fb4ff;
  }
</style>
