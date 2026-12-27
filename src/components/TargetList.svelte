<script>
  import { NO_FILTERS, describeFilters, filterTargets } from '../core/gallery.js'
  import { wheelOf } from '../core/gear.js'
  import { creditsFor, previewFor } from '../core/pack.js'
  import { nightOf } from '../core/sky.js'
  import { MIN_WINDOW_MINUTES, clearTargets, clockTime } from '../core/tonight.js'
  import { FILTERS } from '../data/gear.js'
  import { targets } from '../previews.svelte.js'
  import GalleryFilters from './GalleryFilters.svelte'
  import ImageCredits from './ImageCredits.svelte'
  import TargetCard from './TargetCard.svelte'

  /**
   * @type {{
   *   site: import('../core/sky.js').Site,
   *   trees: import('../core/horizon.js').HorizonPoint[],
   *   rig: import('../core/gear.js').Rig,
   *   date: string,
   *   pack?: import('../core/pack.js').Pack | null,
   *   sizes?: ReadonlyMap<string, number>,
   *   chosen?: import('../core/gallery.js').GalleryFilters,
   *   onfilters?: (chosen: import('../core/gallery.js').GalleryFilters) => void,
   * }}
   *
   * `pack` is the saved preview pack and `sizes` the images of it on this device.
   */
  const {
    site,
    trees,
    rig,
    date,
    pack = null,
    sizes = new Map(),
    chosen = NO_FILTERS,
    onfilters = () => {},
  } = $props()

  const night = $derived(date ? nightOf(date, site) : null)
  const rows = $derived(night ? clearTargets(targets(), { site, trees, rig, filters: FILTERS, night }) : [])
  const cards = $derived(
    filterTargets(rows, chosen).map((row) => {
      const preview = previewFor(pack, row.target.id, rig.id, row.filter.id, sizes)
      const source = preview ? (pack?.sources[preview.image.source]?.name ?? preview.image.source) : ''
      return { row, preview, source }
    }),
  )
  const shown = $derived(cards.flatMap(({ preview }) => (preview && sizes.has(preview.file) ? [preview.file] : [])))
  const count = $derived(
    `${cards.length === rows.length ? '' : `${cards.length} of `}${rows.length} ${rows.length === 1 ? 'target' : 'targets'}`,
  )
</script>

{#if !date}
  <p>Choose a date.</p>
{:else if !night}
  <p>It never gets fully dark at {site.name} on that date, so there is nothing to list.</p>
{:else if !rows.length}
  <p>Nothing is clear for {MIN_WINDOW_MINUTES} minutes in one stretch on that date, away from the trees and the moon.</p>
{:else}
  <GalleryFilters {chosen} wheel={wheelOf(rig, FILTERS)} onchange={onfilters} />
  {#if cards.length}
    <p>
      {count}, highest score first. Each bar runs from dark at {clockTime(night.start, site.tz)} to dawn at
      {clockTime(night.end, site.tz)}, {site.name} time.
    </p>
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
          lacking={!!pack && !preview}
        />
      {/each}
    </ul>
    {#if pack}<ImageCredits credits={creditsFor(pack, shown)} />{/if}
  {:else}
    <p>No target matches these filters: {describeFilters(chosen, FILTERS).join(', ')}.</p>
    <button class="button" type="button" onclick={() => onfilters(NO_FILTERS)}>Clear filters</button>
  {/if}
{/if}

<style>
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
    gap: 20px 16px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
