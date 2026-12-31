<script>
  /**
   * Faint lines up through a chart or a bar at each hour on its axis. It covers its parent, which
   * must be positioned.
   * @type {{ marks: import('../core/altitudeChart.js').AxisMark[] }}
   */
  const { marks } = $props()
</script>

<svg class="hour-lines" viewBox="0 0 100 1" preserveAspectRatio="none" aria-hidden="true">
  {#each marks.filter(({ kind }) => kind === 'hour') as { time, at } (+time)}
    <line x1={(100 * at).toFixed(2)} x2={(100 * at).toFixed(2)} y1="0" y2="1" />
  {/each}
</svg>

<style>
  .hour-lines {
    position: absolute;
    inset: 0;
    height: 100%;
    pointer-events: none;
  }
  line {
    stroke: var(--text);
    stroke-width: 1;
    opacity: 0.2;
    vector-effect: non-scaling-stroke;
  }
</style>
