<script>
  /** @typedef {import('../core/sky.js').Night} Night */

  /**
   * With `planned` given, the clear windows are drawn pale and the planned time solid over them, with a
   * mark where the mount flips.
   * @type {{
   *   windows: import('../core/sky.js').ClearWindow[],
   *   night: Night,
   *   planned?: { start: Date, end: Date, flipAt?: Date }[],
   * }}
   */
  const { windows, night, planned } = $props()

  const percent = (/** @type {number} */ ms) => (100 * ms) / (+night.end - +night.start)
</script>

<!-- The clock times beside the bar say the same thing, so it is hidden from screen readers. -->
<div class="night-bar" aria-hidden="true">
  <div class={["track", { pale: planned }]}>
    {#each windows as { start, end } (+start)}
      <span class="clear" style="left: {percent(+start - +night.start)}%; width: {percent(+end - +start)}%"></span>
    {/each}
    {#each planned ?? [] as { start, end } (+start)}
      <span class="planned" style="left: {percent(+start - +night.start)}%; width: {percent(+end - +start)}%"></span>
    {/each}
  </div>
  {#each planned ?? [] as { start, flipAt } (+start)}
    {#if flipAt}<span class="flip" style="left: {percent(+flipAt - +night.start)}%"></span>{/if}
  {/each}
</div>

<style>
  .night-bar {
    position: relative;
  }
  .track {
    position: relative;
    height: 10px;
    border-radius: 3px;
    background: var(--line);
    overflow: hidden;
  }
  .track span {
    position: absolute;
    top: 0;
    bottom: 0;
    min-width: 2px;
    background: var(--accent);
  }
  .pale .clear {
    opacity: 0.3;
  }
  /* Taller than the bar and edged in the page's color, so it shows over any part of it. */
  .flip {
    position: absolute;
    top: -3px;
    bottom: -3px;
    width: 3px;
    transform: translateX(-50%);
    background: var(--text);
    outline: 2px solid var(--bg);
  }
</style>
