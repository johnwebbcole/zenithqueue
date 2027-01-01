<script>
  import { untrack } from 'svelte'
  import { OWN_FAILED } from '../core/skySources.js'

  /**
   * The choice to use the person's own Astrospheric key, and how that is going. It is told whether a key
   * is saved, never the key, so a saved one isn't on the page (D-49).
   * @type {import('../forecast.svelte.js').ShownOwn & {
   *   on: boolean,
   *   onkey: (key: string) => boolean,
   *   onforget: () => void,
   *   onretry?: () => void,
   *   away?: boolean,
   * }}
   *
   * `on` is whether the forecast is. With it off, a saved key can only be removed, unless this is `away`
   * from the forecast's own choice, where one can be entered first. Leave `onretry` out where no chart is
   * open to ask for.
   */
  const { on, saved, failure, say, asking, used, onkey, onforget, onretry, away = false } = $props()

  const uid = $props.id()
  let problem = $state('')
  let removed = $state(false)
  // Only at the start, so that it doesn't shut on someone who has just removed a key.
  const opened = untrack(() => saved)

  /** What happens next, by failure. */
  const NEXT = {
    connection: 'Check the connection, or try again. The app asks again within the hour.',
    answer: 'Try again, or leave it: the app asks again within the hour.',
    refused: 'It is still saved here, but the app won’t ask with it again. Save a corrected one, or remove it.',
    credits: 'Credits come back on the first of the month. The app looks again each hour.',
    busy: 'The app asks again within the hour.',
    outside: 'It covers North America, Greenland, Iceland, Ireland and the UK.',
  }

  function save(/** @type {SubmitEvent & { currentTarget: HTMLFormElement }} */ event) {
    event.preventDefault()
    const input = event.currentTarget.querySelector('input')
    if (!input?.value.trim()) {
      problem = 'Enter a key first.'
      return
    }
    problem = onkey(input.value) ? '' : 'This browser couldn’t save the key.'
    if (problem) return
    input.value = ''
    removed = false
  }

  function remove() {
    onforget()
    removed = true
  }
</script>

<details open={opened}>
  <summary>Use my Astrospheric Pro key</summary>
  {#if saved}
    <p><strong>Key saved.</strong> {on ? '' : 'It isn’t used while the forecast is off.'}</p>
  {/if}
  {#if away && !on}
    <p>
      To use {saved ? 'it' : 'a key'}, turn on <strong>Use a cloud and temperature forecast</strong>, on
      <a href="#tonight">Tonight</a> or a target’s page. Until then, nothing is sent.
    </p>
  {:else if away && saved && !failure && !used}
    <p>It is first tried when you open a target’s chart.</p>
  {/if}
  {#if (on || away) && (!saved || failure === 'refused')}
    <form class="entry" onsubmit={save}>
      <div class="field">
        <label for="{uid}-key">{saved ? 'Corrected API key' : 'Astrospheric API key'}</label>
        <!-- No name, so that it can't end up in an address. -->
        <input
          id="{uid}-key"
          type="password"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          aria-describedby="{uid}-about"
          aria-invalid={problem ? true : undefined}
          oninput={() => (problem = '')}
        />
        {#if problem}<p role="alert">{problem}</p>{/if}
      </div>
      <div><button type="submit" class="button">Save key</button></div>
    </form>
  {/if}
  {#if on || removed}
    <p role="status">
      {#if removed && !saved}
        Key removed, with what it fetched.
      {:else if asking}
        Asking Astrospheric…
      {:else if saved && failure}
        {OWN_FAILED[failure]}
        {#if say}It says: “{say}”{/if}
        {onretry || (failure !== 'connection' && failure !== 'answer') ? NEXT[failure] : NEXT.busy}
        {#if failure !== 'refused'}Until then, the free services fill the rows.{:else}The free services fill the rows.{/if}
      {/if}
    </p>
  {/if}
  {#if saved}
    <div class="actions">
      {#if on && onretry && (failure === 'connection' || failure === 'answer')}
        <button type="button" class="button" disabled={asking} onclick={onretry}>Ask Astrospheric again</button>
      {/if}
      <button type="button" class="button" onclick={remove}>Remove key</button>
    </div>
  {/if}
  <p id="{uid}-about" class="muted">
    {#if saved}
      Cloud, transparency and seeing under each target’s chart come from Astrospheric, up to about 3 days ahead. It gets
      your key and your position, rounded to about 10 km, and nothing else about your site, at most once an hour while
      a chart is open. Night averages and the temperature drop still come from Open-Meteo. Removing the key also deletes
      what it fetched.
    {:else}
      For Astrospheric Professional members. Cloud, transparency and seeing under each target’s chart then come from
      Astrospheric. It gets your key and your position, rounded to about 10 km, and nothing else about your site. Nothing
      goes there without a key, and the app does all it does without one.
    {/if}
    The key is kept in this browser, and is in no backup. Anyone who can use this browser profile could find it.
  </p>
  {#if used}
    <p>Hourly forecast by <a href="https://www.astrospheric.com/" rel="noreferrer">Astrospheric</a></p>
  {/if}
</details>

<style>
  details {
    margin-bottom: 8px;
  }
  summary {
    display: flex;
    align-items: center;
    min-height: 44px;
    cursor: pointer;
  }
  summary::before {
    content: '▸';
    width: 22px;
    margin-right: 8px;
    text-align: center;
  }
  details[open] > summary::before {
    content: '▾';
  }
  p {
    margin: 0 0 8px;
    overflow-wrap: anywhere;
  }
  p:empty {
    margin: 0;
  }
  form,
  .actions {
    margin-bottom: 12px;
  }
  input,
  button {
    min-height: 44px;
  }
</style>
