<script>
  /**
   * The times under a chart or a list of bars: dark at the left, dawn at the right and the hours
   * between. Hidden from screen readers, since the times are also in words.
   * @type {{ marks: import('../core/altitudeChart.js').AxisMark[] }}
   */
  const { marks } = $props()
</script>

<div class="hour-axis muted" aria-hidden="true">
  {#each marks.filter(({ fits }) => fits) as { time, at, kind, label } (+time)}
    <span class={kind} style={kind === 'hour' ? `left: ${100 * at}%` : undefined}>{label}</span>
  {/each}
</div>

<style>
  .hour-axis {
    position: relative;
    height: 16px;
    margin-top: 2px;
    font-size: 11px;
    line-height: 16px;
  }
  span {
    position: absolute;
    white-space: nowrap;
  }
  .dark {
    left: 0;
  }
  .dawn {
    right: 0;
  }
  .hour {
    transform: translateX(-50%);
  }
</style>
