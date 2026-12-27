<script>
  import { untrack } from 'svelte'
  import { BANDS, BAND_NAMES, filterFields, lightText, validateFilter } from '../core/gear.js'

  /**
   * One filter: its name and the light it lets through.
   * @type {{
   *   filter: import('../core/gear.js').Filter | null,
   *   title: string,
   *   onsave: (spec: import('../core/gear.js').FilterFields) => void,
   *   oncancel: () => void,
   * }}
   *
   * `filter` fills the form, and is null for an empty one.
   */
  const { filter, title, onsave, oncancel } = $props()

  const uid = $props.id()
  let fields = $state(untrack(() => filterFields(filter)))
  /** @type {import('../core/gear.js').FilterErrors} */
  let errors = $state({})

  /** @param {SubmitEvent} event */
  function save(event) {
    event.preventDefault()
    const result = validateFilter($state.snapshot(fields))
    errors = result.errors ?? {}
    if (result.filter) onsave(result.filter)
  }
</script>

<form class="entry" aria-label={title} novalidate onsubmit={save}>
  <h3>{title}</h3>
  <div class="field">
    <label for="{uid}-name">Name</label>
    <input
      id="{uid}-name"
      autocomplete="off"
      bind:value={fields.name}
      aria-invalid={errors.name ? true : undefined}
      aria-describedby={errors.name ? `${uid}-name-error` : undefined}
    />
    {#if errors.name}<p class="error" id="{uid}-name-error" role="alert">{errors.name}</p>{/if}
  </div>
  <fieldset aria-describedby={errors.passes ? `${uid}-passes-error` : undefined}>
    <legend>Light it passes</legend>
    {#each BANDS as band (band)}
      <label><input type="checkbox" value={band} bind:group={fields.passes} />{BAND_NAMES[band]}</label>
    {/each}
  </fieldset>
  <p class="muted" role="status">Passes: {lightText(fields.passes)}.</p>
  {#if errors.passes}<p class="error" id="{uid}-passes-error" role="alert">{errors.passes}</p>{/if}
  <div class="actions">
    <button type="submit" class="button">Save</button>
    <button type="button" class="button" onclick={oncancel}>Cancel</button>
  </div>
</form>

<style>
  h3 {
    margin: 0;
  }
  fieldset {
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    padding: 0;
  }
  fieldset label {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
  }
  /* The form styles its text boxes to fill the line. */
  .entry input[type='checkbox'] {
    width: 20px;
    height: 20px;
    margin: 0;
    accent-color: var(--accent);
  }
  p {
    margin: 0;
  }
</style>
