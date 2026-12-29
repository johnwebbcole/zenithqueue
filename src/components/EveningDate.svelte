<script>
  import { addDays } from '../core/tonight.js'

  /**
   * The evening being looked at. `tonight` is what it is measured against, and `children` are more
   * buttons beside it.
   * @type {{ date: string, tonight: string, onchange: (date: string) => void, children?: import('svelte').Snippet }}
   */
  const { date, tonight, onchange, children } = $props()
</script>

<div class="evening">
  <!-- Not bound: a date that isn't taken up must stay in the field while it is being typed. -->
  <label>Evening of <input type="date" value={date} oninput={(event) => onchange(event.currentTarget.value)} /></label>
  <button type="button" class="button" disabled={!date} onclick={() => onchange(addDays(date, -1))}>Previous night</button>
  <button type="button" class="button" disabled={!date} onclick={() => onchange(addDays(date, 1))}>Next night</button>
  {#if date !== tonight}
    <button type="button" class="button" onclick={() => onchange(tonight)}>Tonight</button>
  {/if}
  {@render children?.()}
</div>

<style>
  .evening {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 8px;
  }
  label {
    display: grid;
    /* A row to itself on a phone, with the buttons under it. */
    flex: 0 1 100%;
  }
  input {
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 9px 12px;
    justify-self: start;
  }
  button {
    min-height: 44px;
  }
</style>
