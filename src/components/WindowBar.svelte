<script>
  /** @typedef {import('../core/sky.js').Night} Night */

  /**
   * With `planned` given, the clear windows are drawn pale and the planned time solid over them.
   * @type {{
   *   windows: import('../core/sky.js').ClearWindow[],
   *   night: Night,
   *   planned?: { start: Date, end: Date }[],
   * }}
   */
  const { windows, night, planned } = $props()

  const percent = (/** @type {number} */ ms) => (100 * ms) / (+night.end - +night.start)
</script>

<!-- The clock times beside the bar say the same thing, so it is hidden from screen readers. -->
<div class={["track", { pale: planned }]} aria-hidden="true">
  {#each windows as { start, end } (+start)}
    <span class="clear" style="left: {percent(+start - +night.start)}%; width: {percent(+end - +start)}%"></span>
  {/each}
  {#each planned ?? [] as { start, end } (+start)}
    <span class="planned" style="left: {percent(+start - +night.start)}%; width: {percent(+end - +start)}%"></span>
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
  .pale .clear {
    opacity: 0.3;
  }
</style>
