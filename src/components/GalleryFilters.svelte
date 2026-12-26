<script>
  import { HOUR_CHOICES, TYPE_NAMES, hoursLabel } from '../core/gallery.js'

  /**
   * @type {{
   *   chosen: import('../core/gallery.js').GalleryFilters,
   *   wheel: import('../core/gear.js').Filter[],
   *   onchange: (chosen: import('../core/gallery.js').GalleryFilters) => void,
   * }}
   *
   * `wheel` holds the filters in the chosen scope's wheel.
   */
  const { chosen, wheel, onchange } = $props()

  const uid = $props.id()
  let open = $state(false)
  const inUse = $derived([chosen.filterId, chosen.minHours, chosen.type].filter(Boolean).length)

  /** @param {Partial<import('../core/gallery.js').GalleryFilters>} changes */
  const change = (changes) => onchange({ ...chosen, ...changes })
</script>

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
      {#each HOUR_CHOICES as hours (hours)}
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
</div>

<style>
  .filters {
    display: flex;
    flex-wrap: wrap;
    gap: 12px 24px;
    margin-top: 12px;
  }
  label {
    display: grid;
  }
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
  .fold {
    display: none;
    min-height: 44px;
    margin-top: 12px;
  }
  /* On a phone they fold behind one button. */
  @media (max-width: 599px) {
    .fold {
      display: inline-block;
    }
    .filters {
      display: none;
    }
    .filters.open {
      display: grid;
    }
  }
</style>
