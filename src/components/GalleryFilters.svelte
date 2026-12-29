<script>
  import { NOT_SHOT, TYPE_NAMES, hourChoices, hoursLabel } from '../core/gallery.js'

  /**
   * @type {{
   *   chosen: import('../core/gallery.js').GalleryFilters,
   *   wheel: import('../core/gear.js').Filter[],
   *   onchange: (chosen: import('../core/gallery.js').GalleryFilters) => void,
   *   hasHours?: boolean,
   *   several?: boolean,
   * }}
   *
   * `wheel` holds the filters in the chosen scope's wheel. `hasHours` offers the targets not shot yet,
   * and `several` the longer times that a run of nights can add up to.
   */
  const { chosen, wheel, onchange, hasHours = false, several = false } = $props()

  const uid = $props.id()
  let open = $state(false)
  const inUse = $derived([chosen.filterId, chosen.minHours, chosen.type, chosen.unshot].filter(Boolean).length)

  /** @param {Partial<import('../core/gallery.js').GalleryFilters>} changes */
  const change = (changes) => onchange({ ...chosen, ...changes })
</script>

<div class="narrow">
  <label class="search">
    Name
    <input
      type="search"
      value={chosen.name}
      placeholder="Such as M31 or Veil"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      enterkeyhint="search"
      oninput={(e) => change({ name: e.currentTarget.value })}
      onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  </label>
  <button class="button fold" type="button" aria-expanded={open} aria-controls={uid} onclick={() => (open = !open)}>
    Filters{inUse ? ` (${inUse} on)` : ''}
  </button>
  <div id={uid} class={['filters', { open }]}>
    <label>
      Filter
      <select value={chosen.filterId} onchange={(e) => change({ filterId: e.currentTarget.value })}>
        <option value="">Any filter</option>
        <!-- One that blocks all light suits nothing. -->
        {#each wheel.filter((filter) => filter.passes.length) as { id, name } (id)}
          <option value={id}>{name}</option>
        {/each}
      </select>
    </label>
    <label>
      Time available
      <select value={chosen.minHours} onchange={(e) => change({ minHours: Number(e.currentTarget.value) })}>
        <option value={0}>Any</option>
        {#each hourChoices(chosen.minHours, several) as hours (hours)}
          <option value={hours}>{hoursLabel(hours)}</option>
        {/each}
      </select>
    </label>
    <label>
      Type
      <select
        value={chosen.type}
        onchange={(e) => change({ type: /** @type {typeof chosen.type} */ (e.currentTarget.value) })}
      >
        <option value="">Any type</option>
        {#each Object.entries(TYPE_NAMES) as [type, name] (type)}
          <option value={type}>{name}</option>
        {/each}
      </select>
    </label>
    {#if hasHours || chosen.unshot}
      <label class="check">
        <input type="checkbox" checked={!!chosen.unshot} onchange={(e) => change({ unshot: e.currentTarget.checked })} />
        {NOT_SHOT}
      </label>
    {/if}
  </div>
</div>

<style>
  .narrow {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 12px 24px;
    margin-top: 12px;
  }
  .filters {
    display: flex;
    flex-wrap: wrap;
    gap: 12px 24px;
  }
  label {
    display: grid;
  }
  input,
  select {
    min-height: 44px;
    max-width: 100%;
    padding: 8px 12px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--bg);
    color: var(--text);
    font: inherit;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
  }
  .check input {
    width: 20px;
    min-height: 20px;
  }
  .fold {
    display: none;
    min-height: 44px;
  }
  /* On a phone they fold behind one button. */
  @media (max-width: 599px) {
    .narrow {
      gap: 12px;
    }
    .search {
      flex: 1;
      min-width: 0;
    }
    .fold {
      display: inline-block;
    }
    .filters {
      display: none;
    }
    .filters.open {
      display: grid;
      flex-basis: 100%;
    }
  }
</style>
