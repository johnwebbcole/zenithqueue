<script>
  import EveningDate from '../components/EveningDate.svelte'
  import NeedsSetup from '../components/NeedsSetup.svelte'
  import PreviewSave from '../components/PreviewSave.svelte'
  import ScopeChoice from '../components/ScopeChoice.svelte'
  import TargetList from '../components/TargetList.svelte'
  import { shownPack } from '../core/pack.js'
  import { maskInUse } from '../core/settings.js'
  import { checkOffered, previews, savePreviews } from '../previews.svelte.js'
  import { lookAt, gallery, gear, progress, rigFor, setDate, settings, shownDate, tonight } from '../state.svelte.js'

  const mask = $derived(maskInUse(settings))
  const date = $derived(shownDate())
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
    <ScopeChoice rigs={gear().rigs} rigId={rig.id} onchange={lookAt} />
    <EveningDate {date} tonight={tonight()} onchange={setDate} />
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

