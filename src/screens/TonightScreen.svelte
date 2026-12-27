<script>
  import EveningDate from '../components/EveningDate.svelte'
  import NeedsSetup from '../components/NeedsSetup.svelte'
  import TonightPlans from '../components/TonightPlans.svelte'
  import { loadChanges } from '../core/nextUp.js'
  import { angleOf, choiceFor, maskInUse, subSecOf } from '../core/settings.js'
  import { tonightAt } from '../core/tonight.js'
  import { allowances, choose, gear, nights, plan, progress, settings } from '../state.svelte.js'

  const mask = $derived(maskInUse(settings))
  const date = $derived(plan.date ?? (settings.site ? tonightAt(new Date(), settings.site) : ''))
  const hours = $derived(progress())
  const choice = $derived(choiceFor(nights.choices, date))
  const changes = $derived(choice.rigId ? loadChanges(localStorage, { date, rigId: choice.rigId }) : [])
</script>

{#if mask}
  <p>Tree line: <a href="#setup">{mask.name}</a></p>
{/if}
{#if settings.site && mask}
  <div class="choices">
    <EveningDate {date} />
  </div>
  <TonightPlans
    site={settings.site}
    trees={mask.points}
    rigs={gear().rigs}
    filters={gear().filters}
    {date}
    progress={hours}
    {choice}
    {changes}
    allowances={allowances()}
    onchoose={(changes) => choose(date, changes)}
    subSec={subSecOf(settings)}
    onsubsec={(subSec) => (settings.subSec = subSec)}
    angleFor={(rigId, targetId) => angleOf(settings, rigId, targetId)}
  />
{:else}
  <NeedsSetup
    hasSite={!!settings.site}
    hasTrees={!!mask}
    to="plan tonight"
    link={mask ? undefined : 'Import your horizon mask'}
  />
{/if}
