<script>
  import { MAX_NIGHTS, nightsFrom } from '../core/nights.js'
  import { nightOf } from '../core/sky.js'
  import { addDays, eveningName, nightName } from '../core/tonight.js'

  /**
   * The nights of a run: the last one, and a box to tick for each expected to be clear.
   * @type {{
   *   evenings: import('../core/nights.js').Evening[],
   *   site: import('../core/sky.js').Site,
   *   onlast: (last: string | null) => void,
   *   ontick: (date: string, ticked: boolean) => void,
   *   children?: import('svelte').Snippet,
   * }}
   *
   * `onlast` gets null to go back to one night. `children` go under the boxes.
   */
  const { evenings, site, onlast, ontick, children } = $props()

  const uid = $props.id()
  const first = $derived(evenings[0]?.date ?? '')
  const last = $derived(evenings.at(-1)?.date ?? '')
  const soonest = $derived(addDays(first, 1))
  const latest = $derived(addDays(first, MAX_NIGHTS - 1))
  const boxes = $derived(
    evenings.map(({ date, ticked, cloud }) => {
      const [weekday, day] = nightName(date).split(', ')
      const forecast = cloud === null ? 'No forecast' : cloud === undefined ? '' : `${cloud}% cloud`
      return { date, ticked, weekday, day, known: nightOf(date, site) ? forecast : 'Not dark' }
    }),
  )
  /** Whether the field holds a date that can't be the last. It stays there, since it may be half typed. */
  let refused = $derived.by(() => {
    void first
    void last
    return false
  })

  function enter(/** @type {string} */ typed) {
    const nights = nightsFrom(first, typed)
    refused = nights.length < 2 || nights.at(-1) !== typed
    if (!refused) onlast(typed)
  }
</script>

<div class="run">
  <div class="last">
    <label>
      Through the evening of
      <input
        type="date"
        value={last}
        min={soonest}
        max={latest}
        aria-invalid={refused || undefined}
        aria-describedby={refused ? `${uid}-refused` : undefined}
        oninput={(event) => enter(event.currentTarget.value)}
      />
    </label>
    <button type="button" class="button" onclick={() => onlast(null)}>One night only</button>
  </div>
  {#if refused}
    <p id="{uid}-refused" class="error" role="alert">
      Pick a last night from {eveningName(soonest)} to {eveningName(latest)}: up to {MAX_NIGHTS} nights in all.
    </p>
  {/if}
  <fieldset>
    <legend>Tick the nights you expect to be clear</legend>
    <div class="nights">
      {#each boxes as { date, ticked, weekday, day, known } (date)}
        <label>
          <span>{weekday}</span>
          <span>{day}</span>
          <input type="checkbox" checked={ticked} onchange={(event) => ontick(date, event.currentTarget.checked)} />
          {#if known}<small>{known}</small>{/if}
        </label>
      {/each}
    </div>
  </fieldset>
  {@render children?.()}
</div>

<style>
  .run {
    max-width: 480px;
    margin-top: 12px;
  }
  .last {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 8px;
  }
  .last label {
    display: grid;
  }
  .last input {
    justify-self: start;
    padding: 9px 12px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--bg);
    color: var(--text);
    font: inherit;
  }
  button {
    min-height: 44px;
  }
  .error {
    margin: 8px 0 0;
  }
  fieldset {
    margin: 12px 0 0;
    padding: 0;
    border: 0;
  }
  legend {
    padding: 0;
  }
  /* Two weeks take two rows, so each box is wide enough to tap on a phone. */
  .nights {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 4px;
    margin-top: 4px;
  }
  .nights label {
    display: grid;
    justify-items: center;
    align-content: start;
    padding: 6px 0;
    border: 1px solid var(--line);
    border-radius: 6px;
    font-size: 0.8125rem;
    line-height: 1.35;
    text-align: center;
    white-space: nowrap;
    cursor: pointer;
  }
  .nights label:has(:checked) {
    border-color: var(--accent);
  }
  .nights input {
    width: 22px;
    height: 22px;
    margin: 4px 0 0;
    accent-color: var(--accent);
  }
  small {
    color: var(--muted);
    font-size: 0.6875rem;
    /* Two lines on a phone. */
    white-space: normal;
  }
</style>
