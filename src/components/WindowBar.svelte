<script>
  /** @typedef {import('../core/sky.js').Night} Night */

  /** @type {{ windows: import('../core/sky.js').ClearWindow[], night: Night }} */
  const { windows, night } = $props()

  const percent = (/** @type {number} */ ms) => (100 * ms) / (+night.end - +night.start)
</script>

<!-- The clock times beside the bar say the same thing, so it is hidden from screen readers. -->
<div class="track" aria-hidden="true">
  {#each windows as { start, end } (+start)}
    <span style="left: {percent(+start - +night.start)}%; width: {percent(+end - +start)}%"></span>
  {/each}
</div>

<style>
  .track {
    position: relative;
    height: 10px;
    border-radius: 3px;
    background: var(--line);
    overflow: hidden;
  }
  span {
    position: absolute;
    top: 0;
    bottom: 0;
    min-width: 2px;
    background: var(--accent);
  }
</style>
