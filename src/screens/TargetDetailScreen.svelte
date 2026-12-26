<script>
  import NeedsSetup from '../components/NeedsSetup.svelte'
  import TargetDetail from '../components/TargetDetail.svelte'
  import { tonightAt } from '../core/tonight.js'
  import { RIGS } from '../data/gear.js'
  import { plan, settings } from '../state.svelte.js'

  /** @type {{ id: string }} */
  const { id } = $props()

  const rig = $derived(RIGS.find((r) => r.id === plan.rigId))
  const date = $derived(plan.date ?? (settings.site ? tonightAt(new Date(), settings.site) : ''))

  // A new address keeps the list's scroll position, which would open this part way down.
  $effect(() => {
    if (id) scrollTo(0, 0)
  })
</script>

{#if settings.site && settings.horizon && rig}
  <TargetDetail {id} site={settings.site} trees={settings.horizon.points} {rig} {date} />
{:else}
  <h1>Target</h1>
  <NeedsSetup hasSite={!!settings.site} hasTrees={!!settings.horizon} to="draw a target" />
{/if}
