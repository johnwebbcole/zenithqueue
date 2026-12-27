<script>
  import NeedsSetup from '../components/NeedsSetup.svelte'
  import TargetDetail from '../components/TargetDetail.svelte'
  import { tonightAt } from '../core/tonight.js'
  import { angleOf, maskInUse } from '../core/settings.js'
  import { previews } from '../previews.svelte.js'
  import { collected, gear, plan, rigFor, setAngle, setGoal, settings } from '../state.svelte.js'

  /** @type {{ id: string }} */
  const { id } = $props()

  const mask = $derived(maskInUse(settings))
  const date = $derived(plan.date ?? (settings.site ? tonightAt(new Date(), settings.site) : ''))
  const rig = $derived(rigFor(date))

  // A new address keeps the list's scroll position, which would open this part way down.
  $effect(() => {
    if (id) scrollTo(0, 0)
  })
</script>

{#if settings.site && mask && rig}
  <TargetDetail
    {id}
    site={settings.site}
    trees={mask.points}
    {rig}
    filters={gear().filters}
    {date}
    pack={previews.saved}
    sizes={previews.sizes}
    chosen={angleOf(settings, rig.id, id)}
    onangle={(angle) => setAngle(rig.id, id, angle)}
    byFilter={collected.imported?.targets[id]}
    imported={!!collected.imported}
    goal={settings.goals?.[id]}
    ongoal={(hours) => setGoal(id, hours)}
  />
{:else}
  <h1>Target</h1>
  <NeedsSetup hasSite={!!settings.site} hasTrees={!!mask} to="draw a target" />
{/if}
