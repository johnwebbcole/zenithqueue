<script>
  import { NO_FILTERS, describeFilters, filterTargets, findByName } from '../core/gallery.js'
  import { wheelOf } from '../core/gear.js'
  import { totalNights } from '../core/nights.js'
  import { creditsFor, emptyText, gearPreview } from '../core/pack.js'
  import { nightOf } from '../core/sky.js'
  import { MIN_WINDOW_MINUTES, clearTargets, clockTime } from '../core/tonight.js'
  import { targets } from '../previews.svelte.js'
  import GalleryFilters from './GalleryFilters.svelte'
  import ImageCredits from './ImageCredits.svelte'
  import TargetCard from './TargetCard.svelte'

  /**
   * @type {{
   *   site: import('../core/sky.js').Site,
   *   trees: import('../core/horizon.js').HorizonPoint[],
   *   rig: import('../core/gear.js').Rig,
   *   filters: import('../core/gear.js').Filter[],
   *   date: string,
   *   pack?: import('../core/pack.js').Pack | null,
   *   sizes?: ReadonlyMap<string, number>,
   *   server?: import('../core/pack.js').ServerState,
   *   progress?: Record<string, import('../core/score.js').Progress>,
   *   chosen?: import('../core/gallery.js').GalleryFilters,
   *   onfilters?: (chosen: import('../core/gallery.js').GalleryFilters) => void,
   *   evenings?: (import('../core/nights.js').Evening & { found?: import('../core/nights.js').NightRows })[],
   * }}
   *
   * `evenings` is given for a run of several nights, which then count in place of `date`. A ticked one
   * has no `found` until it is worked out.
   *
   * `pack` is the preview pack shown, `sizes` the images of it on this device, and `server` how the
   * server answered for its own.
   */
  const {
    site,
    trees,
    rig,
    filters,
    date,
    pack = null,
    sizes = new Map(),
    server = 'answered',
    progress = {},
    chosen = NO_FILTERS,
    onfilters = () => {},
    evenings,
  } = $props()

  const ticked = $derived(evenings?.filter((evening) => evening.ticked) ?? [])
  const done = $derived(ticked.filter(({ found }) => found).length)
  const night = $derived(date && !evenings ? nightOf(date, site) : null)
  /** @type {(import('../core/tonight.js').ClearTarget | import('../core/nights.js').RunTarget)[]} */
  const rows = $derived.by(() => {
    // Nothing until every night is in, or the order would keep changing under a finger.
    if (evenings) return done === ticked.length ? totalNights(targets(), evenings, progress) : []
    return night ? clearTargets(targets(), { site, trees, rig, filters, night, progress }) : []
  })
  /** How the messages name the time looked at. */
  const when = $derived(evenings ? (ticked.length === 1 ? 'on the night ticked' : 'on any night ticked') : 'that night')
  const wheel = $derived(wheelOf(rig, filters))
  // A filter chosen earlier may have left the wheel since.
  const applied = $derived(
    !chosen.filterId || wheel.some(({ id }) => id === chosen.filterId) ? chosen : { ...chosen, filterId: '' },
  )
  const cards = $derived(
    filterTargets(rows, applied).map((row) => {
      const preview = gearPreview(pack, row.target.id, rig, row.filter, sizes)
      const source = preview ? (pack?.sources[preview.image.source]?.name ?? preview.image.source) : ''
      return { row, preview, source }
    }),
  )
  const searched = $derived(applied.name.trim())
  /** A search with nothing else chosen. */
  const searchOnly = $derived(!!searched && !applied.filterId && !applied.minHours && !applied.type && !applied.unshot)
  /** Whether any hours are known, without which every target would be one not shot yet. */
  const hasHours = $derived(Object.values(progress).some(({ hours }) => hours > 0))
  /** Targets with the name searched for that the night's list doesn't have. */
  const elsewhere = $derived.by(() => {
    if (!searched) return []
    const listed = new Set(rows.map((row) => row.target.id))
    return findByName(targets(), (target) => target.names, searched).filter((target) => !listed.has(target.id))
  })
  /** Enough to hold the one meant, without a search for "NGC" filling the screen. */
  const ELSEWHERE_SHOWN = 5
  const shown = $derived(cards.flatMap(({ preview }) => (preview ? [preview.file] : [])))
  const count = $derived(
    `${cards.length === rows.length ? '' : `${cards.length} of `}${rows.length} ${rows.length === 1 ? 'target' : 'targets'}`,
  )
</script>

{#snippet notClear()}
  {#if elsewhere.length}
    <p>
      Not clear for {MIN_WINDOW_MINUTES} minutes in one stretch {when}:
      {#each elsewhere.slice(0, ELSEWHERE_SHOWN) as { id, names }, i (id)}{i ? ', ' : ''}<a href="#targets/{id}">{names[0]}</a
        >{/each}{elsewhere.length > ELSEWHERE_SHOWN ? `, and ${elsewhere.length - ELSEWHERE_SHOWN} more` : ''}.
    </p>
  {/if}
{/snippet}

{#if !date}
  <p>Choose a date.</p>
{:else if evenings && !ticked.length}
  <p>No night is ticked, so there is nothing to list. Tick the ones you expect to be clear.</p>
{:else if evenings && done < ticked.length}
  <p>
    <label>
      Working out the nights: {done} of {ticked.length} done
      <progress value={done} max={ticked.length}></progress>
    </label>
  </p>
{:else if evenings && ticked.every(({ found }) => !found?.night)}
  <p>It never gets fully dark at {site.name} {when}, so there is nothing to list.</p>
{:else if evenings && !rows.length}
  <p>Nothing is clear for {MIN_WINDOW_MINUTES} minutes in one stretch {when}, away from the trees and the moon.</p>
{:else if !evenings && !night}
  <p>It never gets fully dark at {site.name} on that date, so there is nothing to list.</p>
{:else if !rows.length}
  <p>Nothing is clear for {MIN_WINDOW_MINUTES} minutes in one stretch on that date, away from the trees and the moon.</p>
{:else}
  <GalleryFilters chosen={applied} {hasHours} {wheel} several={!!evenings} onchange={onfilters} />
  {#if cards.length}
    <p>
      {#if night}
        {count}, {searched ? 'a whole name first, then ' : ''}highest score first. Each bar runs from dark at {clockTime(night.start, site.tz)} to dawn at
        {clockTime(night.end, site.tz)}, {site.name} time.
      {:else}
        {ticked.length} of {evenings?.length} nights ticked. {count}, {searched ? 'a whole name first, then ' : ''}{ticked.length ===
        1
          ? 'highest score first'
          : 'most clear hours in all first, then the highest average score'}. Each box is a night and its clear hours.
      {/if}
    </p>
    {@render notClear()}
    <ul>
      {#each cards as { row, preview, source } (row.target.id)}
        <TargetCard
          {row}
          {rig}
          {night}
          tz={site.tz}
          {preview}
          {source}
          saved={!!preview && sizes.has(preview.file)}
          missing={emptyText(pack, server)}
        />
      {/each}
    </ul>
    {#if pack}<ImageCredits credits={creditsFor(pack, shown)} />{/if}
  {:else}
    {#if searchOnly}
      <p>No target clear {when} has “{searched}” in its name.</p>
    {:else}
      <p>No target matches these filters: {describeFilters(applied, filters).join(', ')}.</p>
    {/if}
    <button class="button" type="button" onclick={() => onfilters(NO_FILTERS)}>
      Clear {searchOnly ? 'search' : 'filters'}
    </button>
    {@render notClear()}
  {/if}
{/if}

<style>
  progress {
    display: block;
    width: 100%;
    max-width: 480px;
    accent-color: var(--accent);
  }
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
    gap: 20px 16px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
