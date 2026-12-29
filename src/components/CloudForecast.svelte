<script>
  import { CLEAR_PERCENT, FORECAST_DAYS, ageText } from '../core/forecast.js'
  import { clockTime } from '../core/tonight.js'

  /**
   * The choice to use a cloud forecast, what is sent if so, and how old the one shown is.
   * @type {import('../forecast.svelte.js').Shown & { onchange: (on: boolean) => void, onretry: () => void }}
   */
  const { on, fetched, reachable, asking, failure, now, tz, onchange, onretry } = $props()

  const uid = $props.id()
  const when = $derived.by(() => {
    if (fetched === null) return ''
    const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: tz })
    return `${ageText(fetched, now)}, on ${day.format(fetched)} at ${clockTime(new Date(fetched), tz)}`
  })
  const why = $derived(
    failure === 'answer' ? 'Open-Meteo sent no usable forecast.' : 'Open-Meteo couldn’t be reached. Check the connection.',
  )
</script>

<div class="forecast">
  <label>
    <input
      type="checkbox"
      checked={on}
      aria-describedby="{uid}-about"
      onchange={(event) => onchange(event.currentTarget.checked)}
    />
    Use a cloud forecast
  </label>
  <p id="{uid}-about" class="muted">
    {#if on}
      Nights with {CLEAR_PERCENT}% cloud or less are ticked, except those you set yourself. Past about five days it is a rough
      guide. Turning it off deletes the saved forecast.
    {:else}
      Sends your position, rounded to about 10 km, to Open-Meteo, a public weather service. It can keep its logs for up
      to 90 days.
    {/if}
  </p>
  {#if on}
    {#if fetched !== null}
      <p>
        Fetched {when}.
        <a href="https://open-meteo.com/" rel="noreferrer">Weather data by Open-Meteo.com</a>
      </p>
    {:else if !reachable}
      <p>No forecast reaches these nights. It covers the next {FORECAST_DAYS} days.</p>
    {/if}
    <p role="status">
      {#if asking}
        Fetching the forecast…
      {:else if failure}
        {why}
        {fetched === null ? 'Tick the nights yourself, or try again.' : 'This is the last forecast.'}
      {/if}
    </p>
    {#if failure}
      <button type="button" class="button" disabled={asking} onclick={onretry}>Try again</button>
    {/if}
  {/if}
</div>

<style>
  .forecast {
    max-width: 480px;
    margin-top: 12px;
  }
  label {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    cursor: pointer;
  }
  input {
    width: 22px;
    height: 22px;
    margin: 0;
    accent-color: var(--accent);
  }
  p {
    margin: 0 0 8px;
  }
  p:empty {
    margin: 0;
  }
  button {
    min-height: 44px;
  }
</style>
