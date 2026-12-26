<script>
  import ScoreParts from './ScoreParts.svelte'
  import TargetKind from './TargetKind.svelte'
  import WindowBar from './WindowBar.svelte'
  import WindowList from './WindowList.svelte'

  /** @type {{ row: import('../core/tonight.js').ClearTarget, night: import('../core/sky.js').Night, tz: string }} */
  const { row, night, tz } = $props()

  const uid = $props.id()
  let open = $state(false)
</script>

<li>
  <div class="head">
    <h2><a href="#targets/{row.target.id}">{row.target.names[0]}</a></h2>
    <button type="button" aria-expanded={open} aria-controls="{uid}-parts" onclick={() => (open = !open)}>
      <span class="label">Score</span>
      {Math.round(row.score.total)}
    </button>
  </div>
  <div id="{uid}-parts" class="parts" hidden={!open}>
    {#if open}<ScoreParts score={row.score} />{/if}
  </div>
  <TargetKind target={row.target} mosaic={row.mosaic} />
  <p>Filter: {row.filter.name}</p>
  <WindowBar windows={row.windows} {night} />
  <WindowList windows={row.windows} {tz} />
</li>

<style>
  li {
    position: relative;
    padding: 12px 0;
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
  /* The whole row is the link's tap target, apart from the score and its parts. */
  a::after {
    content: '';
    position: absolute;
    inset: 0;
  }
  button,
  .parts {
    position: relative;
    z-index: 1;
  }
  button {
    flex: none;
    min-height: 44px;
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
