<script>
  import { CLEAR_PERCENT, FORECAST_DAYS, ageText } from '../core/forecast.js'
  import { clockTime } from '../core/tonight.js'

  /**
   * The choice to use a cloud, haze and temperature forecast, what is sent if so, and how old the one shown is.
   * @type {import('../forecast.svelte.js').Shown & {
   *   several?: boolean,
   *   onchange: (on: boolean) => void,
   *   onretry: () => void,
   * }}
   *
   * `several` is for a run of nights. A single one has it beside the temperature drop, whose note gives
   * the forecast's age.
   */
  const { several = false, on, fetched, reachable, asking, failure, now, tz, onchange, onretry } = $props()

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
    Use a cloud and temperature forecast
  </label>
  <p id="{uid}-about" class="muted">
    {#if on}
      {#if several}
        Nights with {CLEAR_PERCENT}% cloud or less are ticked, except those you set yourself. Each night’s temperature drop
        is filled in, unless you type one.
      {:else}
        The temperature drop is filled in, unless you type one. With several nights, those with {CLEAR_PERCENT}% cloud or
        less are ticked.
      {/if}
      Cloud and transparency, which is worked out from haze, show by the hour under each target’s chart. Past about five
      days it is a rough guide, with no haze. Turning it off deletes the saved forecast.
    {:else}
      Fills in each night’s temperature drop, and ticks the clear ones of several nights. Also fetches haze, and shows
      cloud and transparency by the hour under each target’s chart. Sends your position, rounded to
      about 10 km, to Open-Meteo, a public weather service. It can keep its logs for up to 90 days.
    {/if}
  </p>
  {#if on}
    {#if fetched !== null}
      <p>
        {#if several}Fetched {when}.{/if}
        <a href="https://open-meteo.com/" rel="noreferrer">Weather data by Open-Meteo.com</a>, with haze from
        Copernicus (CAMS)
      </p>
    {:else if !reachable}
      <p>No forecast reaches {several ? 'these nights' : 'this night'}. It covers the next {FORECAST_DAYS} days.</p>
    {/if}
    <p role="status">
      {#if asking}
        Fetching the forecast…
      {:else if failure}
        {why}
        {fetched !== null
          ? 'This is the last forecast.'
          : several
            ? 'Tick the nights yourself, or try again.'
            : 'Type the drop yourself, or try again.'}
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
