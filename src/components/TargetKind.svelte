<script>
  /** @type {{ target: import('../core/target.js').Target, mosaic: boolean }} */
  const { target, mosaic } = $props()

  /** @type {Record<import('../core/target.js').TargetType, string>} */
  const typeNames = {
    emission: 'Emission nebula',
    planetary: 'Planetary nebula',
    snr: 'Supernova remnant',
    reflection: 'Reflection nebula',
    galaxy: 'Galaxy',
    cluster: 'Star cluster',
  }
</script>

<p class="muted">
  {typeNames[target.type]}
  {#if mosaic}<span class="badge">Mosaic</span>{/if}
</p>

<style>
  p {
    margin: 0 0 8px;
  }
  .badge {
    margin-left: 8px;
    padding: 0 8px;
    border: 1px solid var(--accent);
    border-radius: 4px;
    color: var(--accent);
    font-size: 0.85rem;
  }
</style>
