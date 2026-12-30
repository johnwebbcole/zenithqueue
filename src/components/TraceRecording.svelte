<script>
  import { sizeText, timeText } from '../core/traceRecording.js'
  import { saveFile, shareFiles } from '../platform/saveFile.js'

  /**
   * What to do with the recording of a trace. It is nowhere but here until it is saved, so this stays
   * open until the person closes it.
   * @type {{ recorded: import('../platform/recordTrace.js').Recorded, onclose: () => void }}
   */
  const { recorded, onclose } = $props()

  /** This browser won't share the files together, so each has its own button. */
  let apart = $state(false)
  /** The names of those saved. @type {string[]} */
  let saved = $state([])
  const done = $derived(saved.length === recorded.files.length)

  async function save() {
    const [only] = recorded.files
    if (only && recorded.files.length === 1) return saveOne(only)
    const answer = await shareFiles(recorded.files)
    if (answer === 'shared') saved = recorded.files.map(({ name }) => name)
    apart ||= answer === 'refused'
  }

  /** @param {File} file */
  async function saveOne(file) {
    if ((await saveFile(file)) && !saved.includes(file.name)) saved.push(file.name)
  }
</script>

<dialog
  aria-labelledby="recording-title"
  {@attach (dialog) => dialog.showModal()}
  oncancel={(event) => event.preventDefault()}
  onclose={(event) => event.currentTarget.showModal()}
>
  <h2 id="recording-title">Recording of the trace</h2>
  <p>
    {timeText(recorded.ran)}, {sizeText(recorded.bytes)}{recorded.noVideo ? ', without video, which this browser couldn’t record' : ''}.
    {#if recorded.full}It stopped when it was full.{/if}
  </p>
  <p>The files show your yard and its tree line, so share them only with someone you trust.</p>
  <p role="status">
    {#if done}
      Saved.
    {:else if apart}
      This browser saves them one at a time. Save every file, since they go together.
    {:else}
      It is lost if you close the app before saving it.
    {/if}
  </p>
  <div class="actions">
    {#if apart}
      {#each recorded.files as file, i (file.name)}
        <button type="button" class="button" onclick={() => saveOne(file)}>
          Save {i ? `video${recorded.files.length > 2 ? ` ${i}` : ''}` : 'readings'}{saved.includes(file.name) ? ' again' : ''}
        </button>
      {/each}
    {:else}
      <button type="button" class="button" onclick={save}>{done ? 'Save again' : 'Save recording'}</button>
    {/if}
    <button type="button" class="button" onclick={onclose}>{done ? 'Done' : 'Drop it'}</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(100vw - 32px, 480px);
    max-width: none;
    padding: 16px;
    border: 1px solid var(--accent);
    border-radius: 6px;
    background: var(--bg);
    color: var(--text);
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 60%);
  }
  h2 {
    margin: 0;
  }
  .button {
    min-height: 44px;
  }
</style>
