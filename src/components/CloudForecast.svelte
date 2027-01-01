<script>
  import { CLEAR_PERCENT, FORECAST_DAYS, ageText } from '../core/forecast.js'
  import { clockTime } from '../core/tonight.js'
  import AstrosphericKey from './AstrosphericKey.svelte'

  /**
   * The choice to use a cloud, haze and temperature forecast, what is sent if so, and how old the one shown is.
   * @type {import('../forecast.svelte.js').Shown & {
   *   several?: boolean,
   *   onchange: (on: boolean) => void,
   *   onseeing: (agreed: boolean) => void,
   *   onretry: () => void,
   *   onkey: (key: string) => boolean,
   *   onforget: () => void,
   * }}
   *
   * `several` is for a run of nights. A single one has it beside the temperature drop, whose note gives
   * the forecast's age. `onseeing` is the answer to sending the position to Canada's weather service
   * too, which someone with the forecast on from before it was named hasn't given (D-49). `onkey` saves
   * the person's own Astrospheric key and says whether it could, and `onforget` deletes it.
   */
  const {
    several = false,
    on,
    fetched,
    reachable,
    asking,
    failure,
    seeing,
    own,
    now,
    tz,
    onchange,
    onseeing,
    onretry,
    onkey,
    onforget,
  } = $props()

  const uid = $props.id()
  const when = $derived.by(() => {
    if (fetched === null) return ''
    const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: tz })
    return `${ageText(fetched, now)}, on ${day.format(fetched)} at ${clockTime(new Date(fetched), tz)}`
  })
  const why = $derived(
    failure === 'answer' ? 'Open-Meteo sent no usable forecast.' : 'Open-Meteo couldn’t be reached. Check the connection.',
  )
  const whySeeing = $derived(
    seeing.failure === 'answer'
      ? 'Canada’s weather service sent no usable seeing forecast.'
      : 'Canada’s weather service couldn’t be reached for the seeing. Check the connection.',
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
      cloud and transparency by the hour under each target’s chart{seeing.agreed === false
        ? ''
        : ', with seeing in North America'}.
      {#if seeing.agreed === false}
        Sends your position, rounded to about 10 km, to Open-Meteo, a public weather service. It can keep its logs for up
        to 90 days.
      {:else}
        Sends your position, rounded to about 10 km, and nothing else about your site, to two public weather services:
        Open-Meteo, and Canada’s weather service for seeing. Open-Meteo can keep its logs for up to 90 days.
      {/if}
      {#if own.saved}
        Your Astrospheric key is saved here, so Astrospheric gets that position and the key too.
      {/if}
    {/if}
  </p>
  {#if on && seeing.agreed === undefined}
    <div class="ask" role="group" aria-labelledby="{uid}-seeing">
      <p id="{uid}-seeing">
        <strong>Add seeing by the hour?</strong> In North America, it comes from Canada’s weather service. That would get
        your position, rounded to about 10 km, and nothing else about your site. Nothing goes there unless you add it.
        {#if own.saved}With your Astrospheric key, it is used only when Astrospheric can’t give the seeing.{/if}
      </p>
      <button type="button" class="button" onclick={() => onseeing(true)}>Add seeing</button>
      <button type="button" class="button" onclick={() => onseeing(false)}>No thanks</button>
    </div>
  {:else if on}
    <label>
      <input
        type="checkbox"
        checked={seeing.agreed}
        aria-describedby="{uid}-seeing-about"
        onchange={(event) => onseeing(event.currentTarget.checked)}
      />
      Show seeing too
    </label>
    <p id="{uid}-seeing-about" class="muted">
      {#if seeing.agreed}
        Seeing shows by the hour under each target’s chart, up to about 3 days ahead, in North America only. Turning it
        off deletes what was saved of it.
        {#if own.saved}With your Astrospheric key, it is used only when Astrospheric can’t give the seeing.{/if}
      {:else}
        In North America, shows seeing by the hour under each target’s chart. Sends your position, rounded to about 10 km,
        and nothing else about your site, to Canada’s weather service.
      {/if}
    </p>
  {/if}
  {#if on || own.saved}
    <AstrosphericKey {...own} {on} {onkey} {onforget} {onretry} />
  {/if}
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
    {#if seeing.held}
      <p>
        Seeing:
        <a href="https://eccc-msc.github.io/open-data/en/licence/" rel="noreferrer"
          >Data Source: Environment and Climate Change Canada</a
        >
      </p>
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
      {#if seeing.failure}
        {whySeeing}
      {/if}
    </p>
    {#if failure || seeing.failure}
      <button type="button" class="button" disabled={asking || seeing.asking} onclick={onretry}>Try again</button>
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
  .ask {
    margin-bottom: 12px;
    padding: 12px;
    border: 1px solid var(--accent);
    border-radius: 8px;
  }
  p:empty {
    margin: 0;
  }
  button {
    min-height: 44px;
  }
</style>
