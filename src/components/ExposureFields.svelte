<script>
  import { isDropC, isSubSec } from '../core/settings.js'

  /**
   * What the frame counts are worked out from: the exposure length, and how much it will cool. Only
   * those given are shown, since several nights share an exposure and not a drop.
   * @type {{
   *   subSec?: number,
   *   dropC?: number,
   *   onsubsec?: (subSec: number) => void,
   *   ondrop?: (dropC: number) => void,
   * }}
   */
  const { subSec, dropC, onsubsec = () => {}, ondrop = () => {} } = $props()

  let error = $state('')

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
        value={dropC}
        onchange={(event) =>
          enter(event, { valid: isDropC, value: dropC, save: ondrop, hint: 'Enter a drop of 0 to 50 °C.' })}
      />
    </label>
  {/if}
</div>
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
