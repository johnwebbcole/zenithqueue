<script>
  import { addOwnImage, ownImages, removeOwnImage } from '../ownImageStore.js'
  import { shrinkImage } from '../platform/shrinkImage.js'

  /**
   * The person's own images of one target, kept on this device (D-34).
   * @type {{ targetId: string, name: string }}
   */
  const { targetId, name } = $props()

  /** @type {{ key: number, url: string }[]} */
  let shown = $state.raw([])
  /** Counts the changes, to read the list again after each. */
  let changes = $state(0)
  /** The image whose removal is waiting to be confirmed. */
  let removing = $state(0)
  let busy = $state(false)
  let error = $state('')

  $effect(() => {
    const id = targetId
    // Read again after a change.
    void changes
    let wanted = true
    /** @type {string[]} */
    const made = []
    ownImages(id).then(
      (found) => {
        if (!wanted) return
        shown = found.map(({ key, blob }) => {
          const url = URL.createObjectURL(blob)
          made.push(url)
          return { key, url }
        })
      },
      () => {},
    )
    return () => {
      wanted = false
      shown = []
      for (const url of made) URL.revokeObjectURL(url)
    }
  })

  /** @param {Event & { currentTarget: HTMLInputElement }} event */
  async function add({ currentTarget: input }) {
    const file = input.files?.[0]
    // So that the same file can be picked again.
    input.value = ''
    if (!file) return
    error = ''
    busy = true
    try {
      const small = await shrinkImage(file).catch(() => null)
      if (!small) error = 'That file isn’t an image this browser can read. Try a JPEG or PNG.'
      else {
        await addOwnImage(targetId, small)
        changes++
      }
    } catch {
      error = 'The image couldn’t be saved. Check the free space on this device.'
    }
    busy = false
  }

  /** @param {number} key */
  async function remove(key) {
    if (removing !== key) {
      removing = key
      return
    }
    try {
      await removeOwnImage(key)
      changes++
    } catch {
      error = 'The image couldn’t be removed.'
    }
    removing = 0
  }
</script>

<section>
  <h2>Your images</h2>
  {#each shown as { key, url }, i (key)}
    <figure>
      <img src={url} alt="Your image {i + 1} of {name}" />
      <figcaption>
        <button type="button" class="button" onclick={() => remove(key)}>
          {removing === key ? 'Remove again to confirm' : 'Remove'}
        </button>
      </figcaption>
    </figure>
  {/each}
  <label class="button">
    {busy ? 'Adding…' : 'Add your image'}
    <input class="hidden" type="file" accept="image/*" disabled={busy} onchange={add} />
  </label>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  <p class="muted">A smaller copy is kept on this device only. Backups don’t hold it.</p>
</section>

<style>
  h2 {
    margin-top: 0;
  }
  figure {
    margin: 0 0 12px;
  }
  img {
    display: block;
    width: 100%;
    height: auto;
  }
  figcaption {
    padding-top: 6px;
  }
  button {
    min-height: 44px;
  }
  .hidden {
    position: absolute;
    opacity: 0;
    width: 1px;
    height: 1px;
  }
</style>
