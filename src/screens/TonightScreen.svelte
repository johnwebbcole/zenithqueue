<script>
  import CloudForecast from '../components/CloudForecast.svelte'
  import EveningDate from '../components/EveningDate.svelte'
  import NeedsSetup from '../components/NeedsSetup.svelte'
  import TonightPlans from '../components/TonightPlans.svelte'
  import { loadChanges } from '../core/nextUp.js'
  import { angleOf, choiceFor, maskInUse, subSecOf } from '../core/settings.js'
  import {
    allowances,
    chartNight,
    checkForecast,
    choose,
    clock,
    dropOn,
    forgetAstrosphericKey,
    gear,
    nights,
    progress,
    retryForecast,
    setAstrosphericKey,
    setCloudForecast,
    setDate,
    setSeeingForecast,
    settings,
    shownDate,
    shownForecast,
    skyFor,
    tonight,
  } from '../state.svelte.js'

  const mask = $derived(maskInUse(settings))
  const hasScope = $derived(settings.rigs.length > 0)
  const hasFilter = $derived(settings.filters.length > 0)
  const date = $derived(shownDate())
  const hours = $derived(progress())
  const choice = $derived(choiceFor(nights.choices, date))
  const changes = $derived(choice.rigId ? loadChanges(localStorage, { date, rigId: choice.rigId }) : [])

  // This screen plans one night, even with several chosen on Targets.
  $effect(() => checkForecast([date]))
</script>

<!-- A connection that comes back brings the forecast with it. -->
<svelte:window ononline={() => retryForecast([date])} />

{#if mask}
  <p>Tree line: <a href="#setup">{mask.name}</a></p>
{/if}
{#if settings.site && mask && hasScope && hasFilter}
  <div class="choices">
    <EveningDate {date} tonight={tonight()} onchange={setDate} />
  </div>
  <TonightPlans
    site={settings.site}
    trees={mask.points}
    rigs={gear().rigs}
    filters={gear().filters}
    {date}
    now={clock.now}
    progress={hours}
    {choice}
    {changes}
    allowances={allowances()}
    onchoose={(changes) => choose(date, changes)}
    drop={dropOn(date)}
    {skyFor}
    onchart={chartNight}
    subSec={subSecOf(settings)}
    onsubsec={(subSec) => (settings.subSec = subSec)}
    angleFor={(rigId, targetId) => angleOf(settings, rigId, targetId)}
  >
    {#snippet forecast()}
      <CloudForecast {...shownForecast([date])} onchange={setCloudForecast} onseeing={setSeeingForecast} onkey={setAstrosphericKey} onforget={forgetAstrosphericKey} onretry={() => retryForecast([date])} />
    {/snippet}
  </TonightPlans>
{:else}
  <NeedsSetup
    hasSite={!!settings.site}
    hasTrees={!!mask}
    {hasScope}
    {hasFilter}
    to="plan tonight"
    link={mask ? undefined : 'Import your horizon mask'}
  />
{/if}
