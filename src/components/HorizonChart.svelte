<script>
  import { treeAltitude } from '../core/horizon.js'
  import { horizonLayout } from '../core/horizonChart.js'

  /** @type {{ points: import('../core/horizon.js').HorizonPoint[] }} */
  let { points } = $props()

  // Drawn at the size it is shown, so the labels stay readable on a phone.
  let width = $state(770)

  const layout = $derived(horizonLayout(width))
  const y = (/** @type {number} */ alt) => layout.plotHeight - (alt * layout.plotHeight) / 90

  const trees = $derived.by(() => {
    const { plotWidth, plotHeight } = layout
    const line = Array.from({ length: 361 }, (_, az) => `${(az * plotWidth) / 360},${y(treeAltitude(points, az))}`)
    return `0,${plotHeight} ${line.join(' ')} ${plotWidth},${plotHeight}`
  })
</script>

<div bind:clientWidth={width}>
  <svg
    viewBox="-34 -8 {layout.viewWidth} {layout.plotHeight + 34}"
    role="img"
    aria-label="Height of the trees in each compass direction"
  >
    {#each [0, 30, 60, 90] as alt (alt)}
      <g>
        <line x1="0" x2={layout.plotWidth} y1={y(alt)} y2={y(alt)} class="grid" />
        <text x="-6" y={y(alt) + 4} text-anchor="end">{alt}°</text>
      </g>
    {/each}
    <polygon points={trees} class="trees" />
    {#each layout.compass as { name, x } (x)}
      <text {x} y={layout.plotHeight + 20} text-anchor="middle">{name}</text>
    {/each}
  </svg>
</div>
