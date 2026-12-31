<script>
  import { lightText } from '../core/gear.js'
  import FilterForm from './FilterForm.svelte'

  /**
   * The filter wheel in slot order, to add, change, copy, remove and reorder.
   * @type {{
   *   filters: import('../core/gear.js').Filter[],
   *   uses: (id: string) => string[],
   *   onsave: (spec: import('../core/gear.js').FilterFields, id: string | null) => void,
   *   onremove: (id: string) => void,
   *   onmove: (id: string, by: -1 | 1) => void,
   * }}
   *
   * `uses` says what a filter is used by, before it is removed. A null id adds a filter.
   */
  const { filters, uses, onsave, onremove, onmove } = $props()

  /** The one thing open. @type {{ id: string | null, action: 'edit' | 'copy' | 'add' | 'remove' } | null} */
  let open = $state(null)

  /**
   * @param {import('../core/gear.js').FilterFields} spec
   * @param {string | null} id
   */
  function save(spec, id) {
    onsave(spec, id)
    open = null
  }

  /** @param {string} id */
  function remove(id) {
    onremove(id)
    open = null
  }
</script>

<ol class="gear">
  {#each filters as filter, slot (filter.id)}
    <li>
      {#if open?.id === filter.id && open.action === 'edit'}
        <FilterForm
          {filter}
          title="Edit {filter.name}"
          onsave={(spec) => save(spec, filter.id)}
          oncancel={() => (open = null)}
        />
      {:else if open?.id === filter.id && open.action === 'copy'}
        <FilterForm
          filter={{ ...filter, name: `${filter.name} copy` }}
          title="Copy of {filter.name}"
          onsave={(spec) => save(spec, null)}
          oncancel={() => (open = null)}
        />
      {:else}
        <p>{slot + 1}. <strong>{filter.name}</strong> <span class="muted">{lightText(filter.passes)}</span></p>
        {#if open?.id === filter.id}
          <div class="ask" role="group" aria-label="Remove {filter.name}?">
            <p>Remove <strong>{filter.name}</strong> from the wheel?</p>
            {#each uses(filter.id) as use (use)}
              <p>{use}</p>
            {/each}
            <div class="actions">
              <button type="button" class="button" onclick={() => remove(filter.id)}>Remove</button>
              <button type="button" class="button" onclick={() => (open = null)}>Cancel</button>
            </div>
          </div>
        {:else}
          <div class="actions">
            <button type="button" class="button" aria-label="Move {filter.name} up" disabled={slot === 0} onclick={() => onmove(filter.id, -1)}>
              ↑
            </button>
            <button
              type="button"
              class="button"
              aria-label="Move {filter.name} down"
              disabled={slot === filters.length - 1}
              onclick={() => onmove(filter.id, 1)}
            >
              ↓
            </button>
            <button type="button" class="button" aria-label="Edit {filter.name}" onclick={() => (open = { id: filter.id, action: 'edit' })}>
              Edit
            </button>
            <button type="button" class="button" aria-label="Copy {filter.name}" onclick={() => (open = { id: filter.id, action: 'copy' })}>
              Copy
            </button>
            <button type="button" class="button" aria-label="Remove {filter.name}" onclick={() => (open = { id: filter.id, action: 'remove' })}>
              Remove
            </button>
          </div>
        {/if}
      {/if}
    </li>
  {/each}
</ol>
{#if !filters.length}
  <p>No filter is set up, so no target can be listed or planned.</p>
{:else if !filters.some((filter) => filter.passes.length)}
  <p class="error" role="alert">No filter in the wheel lets light through, so no target can be listed or planned.</p>
{/if}

{#if open?.action === 'add'}
  <FilterForm filter={null} title="New filter" onsave={(spec) => save(spec, null)} oncancel={() => (open = null)} />
{:else}
  <button type="button" class="button" onclick={() => (open = { id: null, action: 'add' })}>Add a filter</button>
{/if}
