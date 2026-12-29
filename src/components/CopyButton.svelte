<script module>
  /**
   * The last copy made, by any button: the clipboard holds one thing, so only one can say it is there.
   * @type {{ by: string, text: string, copied: boolean } | null}
   */
  let last = $state.raw(null)
</script>

<script>
  /**
   * A button that copies text, or shows it selected when the browser refuses.
   * @type {{ text: string, label: string, name?: string }}
   *
   * `name` is what a screen reader says, where the label alone doesn't tell buttons apart.
   */
  const { text, label, name = label } = $props()

  const uid = $props.id()
  /** What became of this button's copy, until the text changes or another button is used. */
  const mine = $derived(last?.by === uid && last.text === text ? last : null)

  async function copy() {
    const copying = text
    try {
      // A page that isn't served securely has no clipboard at all, which lands here too.
      await navigator.clipboard.writeText(copying)
      last = { by: uid, text: copying, copied: true }
    } catch {
      last = { by: uid, text: copying, copied: false }
    }
  }

  /** @param {HTMLTextAreaElement} box */
  function selectAll(box) {
    box.focus()
    box.setSelectionRange(0, box.value.length)
  }
</script>

<button type="button" class="button" aria-label={name} onclick={copy}>{label}</button>
<span role="status">
  {#if mine}{mine.copied ? 'Copied' : 'Couldn’t copy. The text is selected below: copy it from there.'}{/if}
</span>
{#if mine && !mine.copied}
  {#key mine}
    <textarea readonly rows={text.split('\n').length + 1} aria-label="Text to copy" value={text} {@attach selectAll}
    ></textarea>
  {/key}
{/if}

<style>
  button {
    min-height: 44px;
  }
  textarea {
    display: block;
    width: 100%;
    margin-top: 8px;
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 6px;
  }
</style>
