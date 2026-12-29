<script>
  import { outline } from '../core/horizonChart.js'
  import { wrap360 } from '../core/trace.js'

  /**
   * The line traced so far, small enough to sit under the camera's picture.
   * @type {{
   *   points: import('../core/horizon.js').HorizonPoint[],
   *   heading: number | null,
   *   marks?: import('../core/horizon.js').HorizonPoint[],
   *   missing?: { from: number, to: number }[],
   * }}
   * `heading` is where the phone points, to mark on it. `marks` are the points to put a dot on, all of
   * them unless given. `missing` is the stretches still to be swept.
   */
  const { points, heading, marks = points, missing = [] } = $props()

  const HEIGHT = 52
  const NAMES = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N']
  const id = $props.id()

  let width = $state(358)
  const x = (/** @type {number} */ az) => (az * width) / 360
  const y = (/** @type {number} */ alt) => HEIGHT - (alt * HEIGHT) / 90
  const line = $derived(outline(points, 0, 360).map(({ offset, alt }) => `${x(offset)},${y(alt)}`).join(' '))
  /** The missing stretches, with one that crosses north cut in two. */
  const blanks = $derived(
    missing.flatMap(({ from, to }) => {
      const end = from + (wrap360(to - from) || 360)
      return end > 360 ? [{ from, to: 360 }, { from: 0, to: end - 360 }] : [{ from, to: end }]
    }),
  )
  const left = $derived(Math.round(blanks.reduce((sum, { from, to }) => sum + to - from, 0)))
</script>

<div bind:clientWidth={width}>
  <svg
    viewBox="0 0 {width} {HEIGHT + 16}"
    role="img"
    aria-label={left ? `The tree line so far, with ${left}° still missing` : `The tree line so far, from ${points.length} points`}
  >
    <defs>
      <pattern id="{id}-blank" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="6" height="6" class="blank" />
        <line x1="0" x2="0" y2="6" class="stripe" />
      </pattern>
    </defs>
    <rect {width} height={HEIGHT} class="sky" />
    {#if points.length}<polygon points="0,{HEIGHT} {line} {width},{HEIGHT}" class="trees" />{/if}
    {#each blanks as { from, to } (from)}
      <rect x={x(from)} width={x(to - from)} height={HEIGHT} fill="url(#{id}-blank)" />
    {/each}
    {#each marks as { az, alt }, i (i)}
      <circle cx={x(az)} cy={y(alt)} r="3" class="mark" />
    {/each}
    {#if heading !== null}<line x1={x(heading)} x2={x(heading)} y1="0" y2={HEIGHT} class="now" />{/if}
    {#each NAMES as name, i (i)}
      <text x={x(i * 45)} y={HEIGHT + 13} text-anchor={i === 0 ? 'start' : i === 8 ? 'end' : 'middle'}>{name}</text>
    {/each}
  </svg>
</div>

<style>
  .sky {
    fill: none;
    stroke: var(--line);
  }
  .blank {
    fill: var(--bg);
  }
  .stripe {
    stroke: var(--muted);
    stroke-width: 2;
  }
  .mark {
    fill: var(--text);
  }
  .now {
    stroke: var(--accent);
    stroke-width: 2;
  }
</style>
