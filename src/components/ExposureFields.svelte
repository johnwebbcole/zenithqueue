<script>
  import { isDropC, isSubSec } from '../core/settings.js'

  /**
   * What the frame counts are worked out from: the exposure length, and how much it will cool. Only
   * those given are shown, since several nights share an exposure and not a drop. `dropNote` says where a
   * drop that wasn't typed came from. Emptying its field gives `ondrop` undefined.
   * @type {{
   *   subSec?: number,
   *   dropC?: number,
   *   dropNote?: string,
   *   onsubsec?: (subSec: number) => void,
   *   ondrop?: (dropC: number | undefined) => void,
   * }}
   */
  const { subSec, dropC, dropNote = '', onsubsec = () => {}, ondrop = () => {} } = $props()

  const uid = $props.id()

  let error = $state('')
  /** The drop when its field was entered, shown until it is left: a forecast can arrive while one is typed. */
  let held = $state(/** @type {number | null} */ (null))

  /**
   * Keep what was typed when it makes sense, and put the last value back when it doesn't.
   * @param {Event & { currentTarget: HTMLInputElement }} event
   * @param {{ valid: (value: unknown) => boolean, value: number, save: (value: number) => void, hint: string }} field
   */
  function enter({ currentTarget: input }, { valid, value, save, hint }) {
    const typed = input.value.trim() === '' ? NaN : Number(input.value)
    if (valid(typed)) {
      error = ''
      save(typed)
    } else {
      error = hint
      input.value = String(value)
    }
  }

  /** An emptied drop goes back to the forecast's, or 0. Text that isn't a number also reads as empty. */
  function enterDrop(/** @type {Event & { currentTarget: HTMLInputElement }} */ event) {
    const { currentTarget: input } = event
    if (input.value === '' && !input.validity.badInput) {
      error = ''
      ondrop(undefined)
      input.value = String(dropC)
    } else {
      enter(event, { valid: isDropC, value: dropC ?? 0, save: ondrop, hint: 'Enter a drop of 0 to 50 °C.' })
    }
  }
</script>

<div class="fields">
  {#if subSec !== undefined}
    <label>
      Exposure length, seconds
      <input
        type="number"
        inputmode="numeric"
        min="1"
        max="3600"
        value={subSec}
        onchange={(event) =>
          enter(event, { valid: isSubSec, value: subSec, save: onsubsec, hint: 'Enter 1 to 3600 seconds.' })}
      />
    </label>
  {/if}
  {#if dropC !== undefined}
    <label>
      Temperature drop overnight, °C
      <input
        type="number"
        inputmode="decimal"
        min="0"
        max="50"
        step="any"
        value={held ?? dropC}
        aria-describedby={dropNote ? `${uid}-note` : undefined}
        onfocus={() => (held = dropC)}
        onblur={() => (held = null)}
        onchange={enterDrop}
      />
    </label>
  {/if}
</div>
{#if dropC !== undefined && dropNote}<p id="{uid}-note" class="note muted">{dropNote}</p>{/if}
{#if error}<p class="error" role="alert">{error}</p>{/if}

<style>
  .fields {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 12px 24px;
  }
  label {
    display: block;
  }
  .note {
    margin: 6px 0 0;
  }
  input {
    display: block;
    width: 10rem;
    padding: 10px 12px;
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 6px;
  }
</style>
