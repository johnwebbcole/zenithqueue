<script>
  /**
   * What an AI agent last changed, with a way to take it back.
   * @type {{
   *   changes: { text: string }[],
   *   onundo: () => void,
   *   ondismiss: () => void,
   * }}
   *
   * `changes` are those that can still be undone, oldest first. Undoing the last shows the one before it.
   */
  const { changes, onundo, ondismiss } = $props()

  const last = $derived(changes.at(-1))
  const earlier = $derived(changes.length - 1)
</script>

<!-- Always here, so that a screen reader says what appears in it. -->
<div class={{ shown: last }}>
  <p role="status">
    {#if last}
      {last.text}
      {#if earlier > 0}<span class="muted">and {earlier} earlier {earlier === 1 ? 'change' : 'changes'}</span>{/if}
    {/if}
  </p>
  {#if last}
    <div class="actions">
      <button type="button" class="button" onclick={onundo} aria-label="Undo: {last.text}">Undo</button>
      <button type="button" class="button" onclick={ondismiss} aria-label="Dismiss the agent’s changes">Dismiss</button>
    </div>
  {/if}
</div>

<style>
  .shown {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
    margin-bottom: 12px;
    padding: 8px 12px;
    border: 1px solid var(--accent);
    border-radius: 6px;
  }
  p {
    min-width: 0;
    margin: 0;
    overflow-wrap: anywhere;
  }
  button {
    min-height: 44px;
  }
</style>
