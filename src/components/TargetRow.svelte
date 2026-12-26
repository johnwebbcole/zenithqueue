<script>
  import { clockTime } from '../core/tonight.js'
  import WindowBar from './WindowBar.svelte'

  /** @type {{ row: import('../core/tonight.js').ClearTarget, night: import('../core/sky.js').Night, tz: string }} */
  const { row, night, tz } = $props()

  /** @type {Record<import('../core/target.js').TargetType, string>} */
  const typeNames = {
    emission: 'Emission nebula',
    planetary: 'Planetary nebula',
    snr: 'Supernova remnant',
    reflection: 'Reflection nebula',
    galaxy: 'Galaxy',
    cluster: 'Star cluster',
  }

  /** @type {Record<import('../core/sky.js').EndReason, string>} */
  const reasons = { trees: 'trees', low: 'too low', dawn: 'dawn' }
</script>

<li>
  <h2>{row.target.names[0]}</h2>
  <p class="muted">
    {typeNames[row.target.type]}
    {#if row.mosaic}<span class="badge">Mosaic</span>{/if}
  </p>
  <WindowBar windows={row.windows} {night} />
  <ul>
    {#each row.windows as { start, end, endsBecause } (+start)}
      <li>{clockTime(start, tz)} to {clockTime(end, tz)} <span class="muted">ends: {reasons[endsBecause]}</span></li>
    {/each}
  </ul>
</li>

<style>
  li {
    padding: 12px 0;
    border-bottom: 1px solid var(--line);
  }
  h2,
  p {
    margin: 0;
  }
  p {
    margin-bottom: 8px;
  }
  .badge {
    margin-left: 8px;
    padding: 0 8px;
    border: 1px solid var(--accent);
    border-radius: 4px;
    color: var(--accent);
    font-size: 0.85rem;
  }
  ul {
    margin: 6px 0 0;
    padding: 0;
    list-style: none;
  }
  ul li {
    padding: 0;
    border: 0;
  }
</style>
