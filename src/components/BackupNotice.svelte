<script>
  /** @type {{ onexport: () => void }} */
  const { onexport } = $props()
</script>

<aside aria-label="Backup reminder">
  <span>Not backed up since your last change</span>
  <button type="button" class="button" onclick={onexport}>Export settings</button>
  <small class="muted">The file holds your site location and tree lines.</small>
</aside>

<style>
  aside {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 12px;
    margin-bottom: 12px;
    padding: 8px 12px;
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  button {
    padding: 6px 12px;
  }
  small {
    flex-basis: 100%;
  }
</style>
