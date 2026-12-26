<script>
  import TargetKind from './TargetKind.svelte'
  import WindowBar from './WindowBar.svelte'
  import WindowList from './WindowList.svelte'

  /** @type {{ row: import('../core/tonight.js').ClearTarget, night: import('../core/sky.js').Night, tz: string }} */
  const { row, night, tz } = $props()
</script>

<li>
  <h2><a href="#targets/{row.target.id}">{row.target.names[0]}</a></h2>
  <TargetKind target={row.target} mosaic={row.mosaic} />
  <WindowBar windows={row.windows} {night} />
  <WindowList windows={row.windows} {tz} />
</li>

<style>
  li {
    position: relative;
    padding: 12px 0;
    border-bottom: 1px solid var(--line);
  }
  h2 {
    margin: 0;
  }
  /* The whole row is the link's tap target. */
  a::after {
    content: '';
    position: absolute;
    inset: 0;
  }
</style>
