<script>
  import EveningDate from '../components/EveningDate.svelte'
  import NeedsSetup from '../components/NeedsSetup.svelte'
  import TargetList from '../components/TargetList.svelte'
  import { tonightAt } from '../core/tonight.js'
  import { RIGS } from '../data/gear.js'
  import { maskInUse } from '../core/settings.js'
  import { plan, rigFor, settings } from '../state.svelte.js'

  const mask = $derived(maskInUse(settings))
  const date = $derived(plan.date ?? (settings.site ? tonightAt(new Date(), settings.site) : ''))
  const rig = $derived(rigFor(date))
</script>

{#if settings.site && mask && rig}
  <div class="choices">
    <fieldset>
      <legend>Scope</legend>
      {#each RIGS as { id, name } (id)}
        <label>
          <input type="radio" name="scope" value={id} checked={id === rig?.id} onchange={() => (plan.rigId = id)} />{name}
        </label>
      {/each}
    </fieldset>
    <EveningDate {date} />
  </div>
  <TargetList site={settings.site} trees={mask.points} {rig} {date} />
{:else}
  <NeedsSetup hasSite={!!settings.site} hasTrees={!!mask} to="list targets" />
{/if}

