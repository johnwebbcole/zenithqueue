<script>
  import NeedsSetup from '../components/NeedsSetup.svelte'
  import TargetDetail from '../components/TargetDetail.svelte'
  import { tonightAt } from '../core/tonight.js'
  import { angleOf, maskInUse } from '../core/settings.js'
  import { previews } from '../previews.svelte.js'
  import { plan, rigFor, setAngle, settings } from '../state.svelte.js'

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
    {date}
    pack={previews.saved}
    sizes={previews.sizes}
    chosen={angleOf(settings, rig.id, id)}
    onangle={(angle) => setAngle(rig.id, id, angle)}
  />
{:else}
  <h1>Target</h1>
  <NeedsSetup hasSite={!!settings.site} hasTrees={!!mask} to="draw a target" />
{/if}
