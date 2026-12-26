<script>
  /** @type {{ onreload: () => void }} */
  const { onreload } = $props()
</script>

<aside aria-label="App update">
  <span role="status">An update is ready</span>
  <button type="button" class="button" onclick={onreload}>Reload</button>
</aside>

<style>
  aside {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 12px;
    margin-bottom: 12px;
    padding: 8px 12px;
    border: 1px solid var(--accent);
    border-radius: 6px;
  }
  button {
    padding: 6px 12px;
  }
</style>
