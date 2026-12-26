<script>
  import NeedsSetup from '../components/NeedsSetup.svelte'
  import TargetDetail from '../components/TargetDetail.svelte'
  import { tonightAt } from '../core/tonight.js'
  import { maskInUse } from '../core/settings.js'
  import { plan, rigFor, settings } from '../state.svelte.js'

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
  <TargetDetail {id} site={settings.site} trees={mask.points} {rig} {date} />
{:else}
  <h1>Target</h1>
  <NeedsSetup hasSite={!!settings.site} hasTrees={!!mask} to="draw a target" />
{/if}
