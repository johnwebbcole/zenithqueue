<script>
  import { frameArcmin } from '../core/gear.js'
  import { availableMinutes } from '../core/gallery.js'
  import { hoursText } from '../core/progress.js'
  import NightStrip from './NightStrip.svelte'
  import PreviewPicture from './PreviewPicture.svelte'
  import ScoreParts from './ScoreParts.svelte'
  import TargetKind from './TargetKind.svelte'
  import WindowBar from './WindowBar.svelte'
  import WindowList from './WindowList.svelte'

  /**
   * @type {{
   *   row: import('../core/tonight.js').ClearTarget | import('../core/nights.js').RunTarget,
   *   rig: import('../core/gear.js').Rig,
   *   night: import('../core/sky.js').Night | null,
   *   tz: string,
   *   preview: ReturnType<typeof import('../core/pack.js').previewFor>,
   *   saved: boolean,
   *   missing: string,
   *   source: string,
   * }}
   *
   * `night` is the one its bar runs through. A target of several nights has a cell for each instead.
   */
  const { row, rig, night, tz, preview, saved, missing, source } = $props()

  const uid = $props.id()
  let open = $state(false)
  const name = $derived(row.target.names[0])
  /** The nights it can be shot, of several. */
  const clear = $derived('nights' in row ? row.nights.filter(({ minutes }) => minutes).length : 0)
</script>

<li>
  <PreviewPicture
    {preview}
    {saved}
    {missing}
    {source}
    frame={frameArcmin(rig)}
    alt="{name} as framed by the {rig.name}"
  />
  <div class="head">
    <h2><a href="#targets/{row.target.id}">{name}</a></h2>
    <button type="button" aria-expanded={open} aria-controls="{uid}-parts" onclick={() => (open = !open)}>
      <span class="label">{'nights' in row ? 'Average score' : 'Score'}</span>
      {Math.round(row.score.total)}
    </button>
  </div>
  <div id="{uid}-parts" class="parts" hidden={!open}>
    {#if open}<ScoreParts score={row.score} />{/if}
  </div>
  <TargetKind target={row.target} mosaic={row.mosaic} />
  <p>Filter: {row.filter.name}</p>
  {#if row.progress?.goalHours !== undefined}
    <p>Collected: {hoursText(row.progress.hours)} of {row.progress.goalHours} h</p>
  {:else if row.progress?.hours}
    <p>Collected: {hoursText(row.progress.hours)} h</p>
  {/if}
  {#if 'nights' in row}
    <p><strong>{hoursText(availableMinutes(row) / 60)} h</strong> clear in all, over {clear} {clear === 1 ? 'night' : 'nights'}</p>
    <NightStrip nights={row.nights} />
  {:else if night}
    <WindowBar windows={row.windows} {night} />
    <WindowList windows={row.windows} {tz} />
  {/if}
</li>

<style>
  li {
    position: relative;
    min-width: 0;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--line);
  }
  .head {
    display: flex;
    align-items: start;
    justify-content: space-between;
    gap: 12px;
  }
  h2 {
    min-width: 0;
    margin: 8px 0;
  }
  p {
    margin: 0 0 8px;
  }
  /* The whole card is the link's tap target, apart from the score and its parts. */
  a::after {
    content: '';
    position: absolute;
    inset: 0;
    /* Over the picture too. */
    z-index: 1;
  }
  button,
  .parts {
    position: relative;
    z-index: 2;
  }
  button {
    flex: none;
    min-height: 44px;
    margin-top: 4px;
    padding: 8px 12px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--bg);
    color: var(--text);
    font: inherit;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
  }
  button[aria-expanded='true'] {
    border-color: var(--accent);
  }
  .label {
    color: var(--muted);
    font-weight: 400;
  }
</style>
