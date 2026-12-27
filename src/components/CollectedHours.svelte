<script>
  import { filterName, hoursText, hoursToGo } from '../core/progress.js'
  import { isGoal } from '../core/settings.js'
  import { FILTERS } from '../data/gear.js'

  /**
   * @type {{
   *   filters: import('../core/gear.js').Filter[],
   *   byFilter?: Record<string, number>,
   *   imported?: boolean,
   *   goal?: number,
   *   ongoal?: (hours: number | null) => void,
   * }}
   *
   * `filters` is the wheel, which names them. `byFilter` holds this target's hours, and `imported` says whether any hours file is in.
   */
  const { filters, byFilter = {}, imported = false, goal, ongoal = () => {} } = $props()

  const uid = $props.id()
  // Hours stay listed under an example filter's name once it has left the wheel.
  const known = $derived([...filters, ...FILTERS])
  let wrong = $state(false)
  const rows = $derived(Object.entries(byFilter))
  // To the whole second, as the score counts it.
  const total = $derived(Math.round(rows.reduce((sum, [, hours]) => sum + hours, 0) * 3600) / 3600)

  /** @param {Event} event */
  function save(event) {
    const input = /** @type {HTMLInputElement} */ (event.target)
    // A number field reads as empty when what was typed isn't a number.
    const empty = !input.value && !input.validity.badInput
    const hours = Number(input.value)
    wrong = !empty && !isGoal(hours)
    if (!wrong) ongoal(empty ? null : hours)
  }
</script>

<section>
  <h2>Collected hours</h2>
  {#if total > 0}
    <p>{hoursText(total)} h collected.</p>
    <ul>
      {#each rows as [key, hours] (key)}
        <li>{filterName(key, known)}: {hoursText(hours)} h</li>
      {/each}
    </ul>
  {:else if imported}
    <p>None in the imported file.</p>
  {:else}
    <p>No hours imported. <a href="#setup">Import them on Horizon and gear</a>.</p>
  {/if}
  <label for={uid}>Goal, in hours</label>
  <input
    id={uid}
    type="number"
    min="0"
    step="any"
    inputmode="decimal"
    value={goal ?? ''}
    aria-invalid={wrong}
    aria-describedby="{uid}-note"
    onchange={save}
  />
  <p id="{uid}-note" class={wrong ? 'error' : 'muted'} role="status">
    {#if wrong}
      Type hours above 0, up to 1000, or leave it empty.
    {:else if goal === undefined}
      With no goal, it counts as unfinished.
    {:else if total >= goal}
      Goal reached, so it no longer scores as unfinished.
    {:else}
      {hoursToGo(total, goal)} h to go.
    {/if}
  </p>
</section>

<style>
  label {
    display: block;
  }
  input {
    width: 8em;
    min-height: 44px;
    padding: 8px 12px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--bg);
    color: var(--text);
    font: inherit;
  }
</style>
