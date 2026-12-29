<script>
  import EveningDate from '../components/EveningDate.svelte'
  import NeedsSetup from '../components/NeedsSetup.svelte'
  import ScopeChoice from '../components/ScopeChoice.svelte'
  import TargetDetail from '../components/TargetDetail.svelte'
  import { shownPack } from '../core/pack.js'
  import { angleOf, choiceFor, maskInUse, subSecOf } from '../core/settings.js'
  import { checkOffered, previews } from '../previews.svelte.js'
  import {
    allowances,
    choose,
    collected,
    gear,
    lookAt,
    nights,
    progress,
    rigFor,
    setAngle,
    setDate,
    setGoal,
    settings,
    shownDate,
    tonight,
  } from '../state.svelte.js'

  /** @type {{ id: string, back?: { href: string, label: string } }} */
  const { id, back } = $props()

  const mask = $derived(maskInUse(settings))
  const date = $derived(shownDate())
  const rig = $derived(rigFor(date))

  // A page opened directly has no pack to take its picture from until the server is asked.
  $effect(() => {
    checkOffered()
  })

  // A new address keeps the list's scroll position, which would open this part way down.
  $effect(() => {
    if (id) scrollTo(0, 0)
  })
</script>

<!-- A connection that comes back brings the pictures with it. -->
<svelte:window ononline={checkOffered} />

{#if settings.site && mask && rig}
  {#snippet controls()}
    <div class="choices">
      <ScopeChoice rigs={gear().rigs} rigId={rig.id} onchange={lookAt} />
      <EveningDate {date} tonight={tonight()} onchange={setDate} />
    </div>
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
    dropC={choiceFor(nights.choices, date).dropC}
    allowances={allowances()}
    onsubsec={(subSec) => (settings.subSec = subSec)}
    ondrop={(dropC) => choose(date, { dropC })}
  />
{:else}
  <h1>Target</h1>
  <NeedsSetup hasSite={!!settings.site} hasTrees={!!mask} to="draw a target" />
{/if}

<style>
  .choices {
    margin-bottom: 16px;
  }
</style>
