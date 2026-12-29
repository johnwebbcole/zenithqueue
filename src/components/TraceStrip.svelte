<script>
  import { outline } from '../core/horizonChart.js'

  /**
   * The line traced so far, small enough to sit under the camera's picture.
   * @type {{ points: import('../core/horizon.js').HorizonPoint[], heading: number | null }}
   * `heading` is where the phone points, to mark on it.
   */
  const { points, heading } = $props()

  const HEIGHT = 52
  const NAMES = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N']

  let width = $state(358)
  const x = (/** @type {number} */ az) => (az * width) / 360
  const y = (/** @type {number} */ alt) => HEIGHT - (alt * HEIGHT) / 90
  const line = $derived(outline(points, 0, 360).map(({ offset, alt }) => `${x(offset)},${y(alt)}`).join(' '))
</script>

<div bind:clientWidth={width}>
  <svg viewBox="0 0 {width} {HEIGHT + 16}" role="img" aria-label="The tree line so far, from {points.length} points">
    <rect {width} height={HEIGHT} class="sky" />
    {#if points.length}<polygon points="0,{HEIGHT} {line} {width},{HEIGHT}" class="trees" />{/if}
    {#each points as { az, alt } (az)}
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
  .mark {
    fill: var(--text);
  }
  .now {
    stroke: var(--accent);
    stroke-width: 2;
  }
</style>
