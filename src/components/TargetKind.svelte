<script>
  import { TYPE_NAMES } from '../core/gallery.js'

  /** @type {{ target: import('../core/target.js').Target, mosaic: boolean }} */
  const { target, mosaic } = $props()
</script>

<p class="muted">
  {TYPE_NAMES[target.type]}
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
