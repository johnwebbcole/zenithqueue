<script>
  /**
   * The key to a chart and its bar: a sample of each mark, drawn with the classes that draw the mark.
   * @type {{ marks: import('../core/chartKey.js').Mark[] }}
   */
  const { marks } = $props()
</script>

<ul class="chart-key">
  {#each marks as { id, label } (id)}
    <li data-mark={id}>
      {#if id === 'clear'}
        <span class="stretch mark-bar mark-pale"></span>
      {:else if id === 'planned'}
        <span class="stretch mark-bar"></span>
      {:else if id === 'flip'}
        <span class="flip mark-flip"></span>
      {:else}
        <svg width="20" height="12" viewBox="0 0 20 12" aria-hidden="true">
          {#if id === 'trees'}
            <rect width="20" height="12" class="trees" />
          {:else if id === 'clear-band'}
            <rect width="20" height="12" class="mark-clear-band" />
            <line x1="0" x2="20" y1="6" y2="6" class="mark-clear mark-pale" />
          {:else}
            <line x1="0" x2="20" y1="6" y2="6" class="mark-{id}" />
          {/if}
        </svg>
      {/if}
      {label}
    </li>
  {/each}
</ul>

<style>
  .chart-key {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    margin: 8px 0;
    padding: 0;
    list-style: none;
    color: var(--muted);
    font-size: 0.85rem;
  }
  li {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  svg,
  span {
    flex: none;
  }
  /* The page's own style stretches a drawing to the width it is in. */
  svg {
    width: 20px;
    height: 12px;
  }
  .stretch {
    width: 20px;
    height: 10px;
    border-radius: 3px;
  }
  .flip {
    width: 3px;
    height: 16px;
    margin: 0 8px;
  }
</style>
