<script>
  import NeedsSetup from '../components/NeedsSetup.svelte'
  import TargetDetail from '../components/TargetDetail.svelte'
  import { tonightAt } from '../core/tonight.js'
  import { RIGS } from '../data/gear.js'
  import { maskInUse } from '../core/settings.js'
  import { plan, settings } from '../state.svelte.js'

  /** @type {{ id: string }} */
  const { id } = $props()

  const mask = $derived(maskInUse(settings))
  const rig = $derived(RIGS.find((r) => r.id === plan.rigId))
  const date = $derived(plan.date ?? (settings.site ? tonightAt(new Date(), settings.site) : ''))

  // A new address keeps the list's scroll position, which would open this part way down.
  $effect(() => {
    if (id) scrollTo(0, 0)
  })
</script>

{#if settings.site && mask && rig}
  <TargetDetail {id} site={settings.site} trees={mask.points} {rig} {date} />
{:else}
  <h1>Target</h1>
  <NeedsSetup hasSite={!!settings.site} hasTrees={!!mask} to="draw a target" />
{/if}
