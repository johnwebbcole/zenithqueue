<script>
  import CloudForecast from '../components/CloudForecast.svelte'
  import EveningDate from '../components/EveningDate.svelte'
  import NeedsSetup from '../components/NeedsSetup.svelte'
  import PreviewSave from '../components/PreviewSave.svelte'
  import ScopeChoice from '../components/ScopeChoice.svelte'
  import SeveralNights from '../components/SeveralNights.svelte'
  import TargetList from '../components/TargetList.svelte'
  import { NightWork } from '../core/nightWork.js'
  import { shownPack } from '../core/pack.js'
  import { maskInUse } from '../core/settings.js'
  import { nightRows, workOut } from '../nightWork.svelte.js'
  import { checkOffered, previews, savePreviews, targets } from '../previews.svelte.js'
  import {
    checkForecast,
    lookAt,
    gallery,
    forgetAstrosphericKey,
    gear,
    progress,
    retryForecast,
    rigFor,
    setAstrosphericKey,
    setCloudForecast,
    setDate,
    setLastNight,
    setSeeingForecast,
    settings,
    shownDate,
    shownEvenings,
    shownForecast,
    startNights,
    tickNight,
    tonight,
  } from '../state.svelte.js'

  const mask = $derived(maskInUse(settings))
  const date = $derived(shownDate())
  const rig = $derived(rigFor(date))
  const hours = $derived(progress())
  const several = $derived(shownEvenings().length > 1)
  // Plain copies, since the sky is worked out from them many thousands of times.
  const options = $derived(
    several && settings.site && mask && rig
      ? { site: $state.snapshot(settings.site), trees: $state.snapshot(mask.points), rig, filters: gear().filters }
      : null,
  )
  const key = $derived(options && NightWork.keyOf(options))
  const evenings = $derived(
    key ? shownEvenings().map((evening) => ({ ...evening, found: nightRows(key, evening.date) })) : undefined,
  )

  // Work out the ticked nights not known yet. A change stops it and starts on what is then left.
  $effect(() => {
    if (!options) return
    const stop = new AbortController()
    const dates = shownEvenings().flatMap(({ date, ticked }) => (ticked ? [date] : []))
    workOut(targets(), options, dates, stop.signal)
    return () => stop.abort()
  })

  // The app may have started with no connection, so look again on each visit.
  $effect(() => {
    checkOffered()
  })
  // Nothing here uses it for a single night.
  $effect(() => {
    if (several) checkForecast()
  })

  function connected() {
    checkOffered()
    if (several) retryForecast()
  }
</script>

<!-- A connection that comes back brings the pictures and the forecast with it. -->
<svelte:window ononline={connected} />

{#if settings.site && mask && rig && settings.filters.length}
  <div class="choices">
    <ScopeChoice rigs={gear().rigs} rigId={rig.id} onchange={lookAt} />
    <EveningDate {date} tonight={tonight()} onchange={setDate}>
      {#if date && !several}
        <button type="button" class="button" onclick={startNights}>Several nights</button>
      {/if}
    </EveningDate>
  </div>
  {#if several}
    <SeveralNights evenings={shownEvenings()} site={settings.site} onlast={setLastNight} ontick={tickNight}>
      <CloudForecast {...shownForecast()} several onchange={setCloudForecast} onseeing={setSeeingForecast} onkey={setAstrosphericKey} onforget={forgetAstrosphericKey} onretry={() => retryForecast()} />
    </SeveralNights>
  {/if}
  <PreviewSave
    offered={previews.offered}
    saved={previews.saved}
    sizes={previews.sizes}
    status={previews.status}
    failure={previews.failure}
    onsave={savePreviews}
  />
  <TargetList
    site={settings.site}
    trees={mask.points}
    {rig}
    filters={gear().filters}
    {date}
    {evenings}
    pack={shownPack(previews.saved, previews.offered)}
    sizes={previews.sizes}
    server={previews.server}
    progress={hours}
    chosen={gallery.chosen}
    onfilters={(chosen) => (gallery.chosen = chosen)}
  />
{:else}
  <NeedsSetup
    hasSite={!!settings.site}
    hasTrees={!!mask}
    hasScope={!!rig}
    hasFilter={settings.filters.length > 0}
    to="list targets"
  />
{/if}

