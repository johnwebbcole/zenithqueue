<script>
  /**
   * @type {{
   *   masks: import('../core/settings.js').Mask[],
   *   chosenId: string | null,
   *   onchoose: (id: string) => void,
   *   onrename: (id: string, name: string) => void,
   *   onremove: (id: string) => void,
   * }}
   */
  const { masks, chosenId, onchoose, onrename, onremove } = $props()

  /** The one row being renamed or waiting to be removed. @type {{ id: string, action: 'rename' | 'remove' } | null} */
  let open = $state(null)
  let name = $state('')
  let error = $state('')

  const select = (/** @type {HTMLInputElement} */ input) => input.select()

  /**
   * @param {string} id
   * @param {'rename' | 'remove'} action
   * @param {string} [current]
   */
  function start(id, action, current = '') {
    open = { id, action }
    name = current
    error = ''
  }

  /** @param {SubmitEvent} event */
  function rename(event) {
    event.preventDefault()
    if (!open) return
    try {
      onrename(open.id, name)
      open = null
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Couldn’t rename it.'
    }
  }

  function remove() {
    if (!open) return
    onremove(open.id)
    open = null
  }
</script>

<ul>
  {#each masks as mask (mask.id)}
    <li>
      {#if open?.id === mask.id && open.action === 'rename'}
        <form onsubmit={rename}>
          <input
            type="text"
            aria-label="New name for {mask.name}"
            autocomplete="off"
            bind:value={name}
            {@attach select}
            onkeydown={(event) => event.key === 'Escape' && (open = null)}
          />
          <button type="submit" class="button">Save</button>
          <button type="button" class="button" onclick={() => (open = null)}>Cancel</button>
        </form>
        {#if error}<p class="error" role="alert">{error}</p>{/if}
      {:else if open?.id === mask.id}
        <div class="confirm" role="group" aria-label="Remove {mask.name}?">
          <span class="question">Remove <strong>{mask.name}</strong>?</span>
          <button type="button" class="button" onclick={remove}>Remove</button>
          <button type="button" class="button" onclick={() => (open = null)}>Cancel</button>
        </div>
      {:else}
        <div class="row">
          <label>
            <input type="radio" name="mask" value={mask.id} checked={mask.id === chosenId} onchange={() => onchoose(mask.id)} />
            <span class="name">{mask.name}</span>
          </label>
          <button type="button" class="button" aria-label="Rename {mask.name}" onclick={() => start(mask.id, 'rename', mask.name)}>Rename</button>
          <button type="button" class="button" aria-label="Remove {mask.name}" onclick={() => start(mask.id, 'remove')}>Remove</button>
        </div>
      {/if}
    </li>
  {/each}
</ul>

<style>
  ul {
    margin: 0 0 12px;
    padding: 0;
    list-style: none;
  }
  li {
    padding: 6px 0;
    border-bottom: 1px solid var(--line);
  }
  .row,
  form,
  .confirm {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  label {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 10px;
    min-width: 0;
    padding: 10px 0;
    cursor: pointer;
  }
  input[type='radio'] {
    margin: 0;
    accent-color: var(--accent);
  }
  .name,
  .question {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .question {
    flex: 1;
    min-width: 0;
  }
  input[type='text'] {
    flex: 1;
    min-width: 0;
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 9px 12px;
  }
  .button {
    padding: 8px 12px;
  }
  p {
    margin: 4px 0 0;
  }
</style>
