<script>
  /**
   * Rows of a shot list, each with its name and what to set. `after` adds controls under a value.
   * @type {{ rows: import('../core/shotList.js').Row[], after?: import('svelte').Snippet<[string]> }}
   */
  const { rows, after } = $props()
</script>

<dl>
  {#each rows as { label, value } (label)}
    <div>
      <dt>{label}</dt>
      <dd>
        {value}
        {@render after?.(label)}
      </dd>
    </div>
  {/each}
</dl>

<style>
  dl {
    margin: 0;
  }
  div {
    display: grid;
    grid-template-columns: 7rem minmax(0, 1fr);
    gap: 12px;
    padding: 8px 0;
    border-bottom: 1px solid var(--line);
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
    font-variant-numeric: tabular-nums;
  }
</style>
