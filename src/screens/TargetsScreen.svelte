<script>
  import EveningDate from '../components/EveningDate.svelte'
  import NeedsSetup from '../components/NeedsSetup.svelte'
  import PreviewSave from '../components/PreviewSave.svelte'
  import TargetList from '../components/TargetList.svelte'
  import { shownPack } from '../core/pack.js'
  import { tonightAt } from '../core/tonight.js'
  import { maskInUse } from '../core/settings.js'
  import { checkOffered, previews, savePreviews } from '../previews.svelte.js'
  import { gallery, gear, plan, progress, rigFor, settings } from '../state.svelte.js'

  const mask = $derived(maskInUse(settings))
  const date = $derived(plan.date ?? (settings.site ? tonightAt(new Date(), settings.site) : ''))
  const rig = $derived(rigFor(date))
  const hours = $derived(progress())

  // The app may have started with no connection, so look again on each visit.
  $effect(() => {
    checkOffered()
  })
</script>

<!-- A connection that comes back brings the pictures with it. -->
<svelte:window ononline={checkOffered} />

{#if settings.site && mask && rig}
  <div class="choices">
    <fieldset>
      <legend>Scope</legend>
      {#each gear().rigs as { id, name } (id)}
        <label>
          <input type="radio" name="scope" value={id} checked={id === rig?.id} onchange={() => (plan.rigId = id)} />{name}
        </label>
      {/each}
    </fieldset>
    <EveningDate {date} />
  </div>
  <PreviewSave
    offered={previews.offered}
    saved={previews.saved}
    sizes={previews.sizes}
    status={previews.status}
    failure={previews.failure}
    onsave={savePreviews}
  />
  <TargetList
    site={settings.site}
    trees={mask.points}
    {rig}
    filters={gear().filters}
    {date}
    pack={shownPack(previews.saved, previews.offered)}
    sizes={previews.sizes}
    server={previews.server}
    progress={hours}
    chosen={gallery.chosen}
    onfilters={(chosen) => (gallery.chosen = chosen)}
  />
{:else}
  <NeedsSetup hasSite={!!settings.site} hasTrees={!!mask} to="list targets" />
{/if}

