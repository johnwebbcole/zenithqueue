<script>
  import CloudForecast from '../components/CloudForecast.svelte'
  import EveningDate from '../components/EveningDate.svelte'
  import NeedsSetup from '../components/NeedsSetup.svelte'
  import ScopeChoice from '../components/ScopeChoice.svelte'
  import SeveralNights from '../components/SeveralNights.svelte'
  import TargetDetail from '../components/TargetDetail.svelte'
  import { shownPack } from '../core/pack.js'
  import { angleOf, maskInUse, subSecOf } from '../core/settings.js'
  import { checkOffered, previews } from '../previews.svelte.js'
  import {
    allowances,
    chartNight,
    checkForecast,
    choose,
    collected,
    dropOn,
    forgetAstrosphericKey,
    gear,
    lookAt,
    progress,
    retryForecast,
    rigFor,
    setAngle,
    setAstrosphericKey,
    setCloudForecast,
    setDate,
    setGoal,
    setLastNight,
    setSeeingForecast,
    settings,
    shownDate,
    shownEvenings,
    shownForecast,
    skyFor,
    tickNight,
    tonight,
  } from '../state.svelte.js'

  /** @type {{ id: string, back?: { href: string, label: string } }} */
  const { id, back } = $props()

  const mask = $derived(maskInUse(settings))
  const date = $derived(shownDate())
  const rig = $derived(rigFor(date))
  const evenings = $derived(shownEvenings().length > 1 ? shownEvenings() : undefined)

  // A page opened directly has no pack to take its picture from until the server is asked.
  $effect(() => {
    checkOffered()
  })
  $effect(() => checkForecast())

  function connected() {
    checkOffered()
    retryForecast()
  }

  // A new address keeps the list's scroll position, which would open this part way down.
  $effect(() => {
    if (id) scrollTo(0, 0)
  })
</script>

<!-- A connection that comes back brings the pictures and the forecast with it. -->
<svelte:window ononline={connected} />

{#if settings.site && mask && rig}
  {#snippet controls()}
    <div class="choices">
      <ScopeChoice rigs={gear().rigs} rigId={rig.id} onchange={lookAt} />
      <EveningDate {date} tonight={tonight()} onchange={setDate} />
    </div>
    {#if evenings && settings.site}
      <SeveralNights {evenings} site={settings.site} onlast={setLastNight} ontick={tickNight}>
        <CloudForecast {...shownForecast()} several onchange={setCloudForecast} onseeing={setSeeingForecast} onkey={setAstrosphericKey} onforget={forgetAstrosphericKey} onretry={() => retryForecast()} />
      </SeveralNights>
    {/if}
  {/snippet}
  {#snippet forecast()}
    <CloudForecast {...shownForecast()} onchange={setCloudForecast} onseeing={setSeeingForecast} onkey={setAstrosphericKey} onforget={forgetAstrosphericKey} onretry={() => retryForecast()} />
  {/snippet}
  <TargetDetail
    {id}
    {back}
    {controls}
    site={settings.site}
    trees={mask.points}
    {rig}
    filters={gear().filters}
    {date}
    {evenings}
    pack={shownPack(previews.saved, previews.offered)}
    sizes={previews.sizes}
    server={previews.server}
    chosen={angleOf(settings, rig.id, id)}
    onangle={(angle) => setAngle(rig.id, id, angle)}
    byFilter={collected.imported?.targets[id]}
    imported={!!collected.imported}
    goal={settings.goals?.[id]}
    ongoal={(hours) => setGoal(id, hours)}
    progress={progress()[id]}
    subSec={subSecOf(settings)}
    dropFor={dropOn}
    {forecast}
    {skyFor}
    onchart={chartNight}
    allowances={allowances()}
    onsubsec={(subSec) => (settings.subSec = subSec)}
    ondrop={(dropC, on) => choose(on, { dropC })}
  />
{:else}
  <h1>Target</h1>
  <NeedsSetup hasSite={!!settings.site} hasTrees={!!mask} hasScope={!!rig} to="draw a target" />
{/if}

<style>
  .choices {
    margin-bottom: 16px;
  }
</style>
