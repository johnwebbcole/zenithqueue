<script>
  import { pictureFrom, pictureSize } from '../core/pack.js'
  import { readImage } from '../packStore.js'

  /**
   * One target in a scope's frame, or an empty box of that shape. A picture saved on this device is
   * read from it, and any other is fetched from the server, either only once it comes near the
   * screen. It is never brightened (D-28). A picture that reaches past the frame shows only the
   * frame, unless there is an overlay.
   * @type {{
   *   preview: ReturnType<typeof import('../core/pack.js').previewFor>,
   *   saved: boolean,
   *   missing: string,
   *   source: string,
   *   frame: [number, number],
   *   alt: string,
   *   overlay?: import('svelte').Snippet,
   * }}
   *
   * `saved` says the picture is on this device, `missing` what to say where there is no picture,
   * `source` names where it came from, and `frame` is the scope's width and height in arcminutes.
   * With an `overlay`, the box is a square as wide as the frame's diagonal, so that the frame can be
   * turned over the picture. The overlay covers that square.
   */
  const { preview, saved, missing, source, frame, alt, overlay } = $props()

  const diagonal = $derived(Math.hypot(...frame))

  const from = $derived(pictureFrom(preview, saved, import.meta.env.BASE_URL))
  const file = $derived(from && 'file' in from ? from.file : undefined)
  const address = $derived(from && 'url' in from ? from.url : undefined)
  const image = $derived(preview?.image)
  // A borrowed picture spans more than the frame, so all of it shows, with the frame drawn on it.
  const borrowed = $derived(preview?.borrowed && !overlay ? image?.covers : undefined)
  const box = $derived(overlay ? /** @type {[number, number]} */ ([diagonal, diagonal]) : (borrowed ?? frame))
  const size = $derived(pictureSize(image?.covers, frame, box))
  // A saved picture that gets replaced by a wider one is read again.
  const wide = $derived(!!image?.covers)

  /** The picture's name in the pack. */
  const name = $derived(preview?.file)
  /** The picture last near the screen. Another one, such as for another scope, waits its turn. */
  let seen = $state('')
  /** A saved picture, read from this device. */
  let url = $state('')
  /** The address that couldn't be fetched, and why. */
  let failed = $state.raw({ address: '', why: '' })

  const src = $derived.by(() => {
    if (file) return url
    return address && seen === name && failed.address !== address ? address : ''
  })
  const why = $derived(!preview ? missing : address && failed.address === address ? failed.why : '')

  function fail() {
    const reason = navigator.onLine ? 'This picture couldn’t be fetched' : 'No connection'
    failed = { address: address ?? '', why: `${reason}, and this picture isn’t saved on this device.` }
  }

  const retry = () => (failed = { address: '', why: '' })

  /**
   * Note `wanted` as seen once the box is near the screen. A new picture starts a new observer, so it
   * is judged by where the box is now, which a re-sorted list may have moved.
   * @param {string | undefined} wanted
   * @returns {(node: Element) => () => void}
   */
  const watch = (wanted) => (node) => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (wanted && entries.at(-1)?.isIntersecting) seen = wanted
      },
      { rootMargin: '400px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }

  $effect(() => {
    void wide
    if (!file || seen !== file) return
    let made = ''
    let wanted = true
    readImage(file).then(
      (blob) => {
        if (wanted && blob) url = made = URL.createObjectURL(blob)
      },
      () => {},
    )
    return () => {
      wanted = false
      url = ''
      if (made) URL.revokeObjectURL(made)
    }
  })
</script>

<svelte:window ononline={retry} />

<figure>
  <div class="frame" style:aspect-ratio="{box[0]} / {box[1]}" {@attach watch(name)}>
    {#if src}
      <img {src} {alt} style:width="{size.width}%" style:height="{size.height}%" onerror={file ? undefined : fail} />
      {#if borrowed}
        <span class="outline" style:width="{(100 * frame[0]) / box[0]}%" style:height="{(100 * frame[1]) / box[1]}%"></span>
      {/if}
    {:else if why}
      <span class="muted why-empty">{why}</span>
    {/if}
    {@render overlay?.()}
  </div>
  {#if image}
    <figcaption class="muted">
      Survey data{image.kind === 'broadband' ? ', broadband image' : ''} · {source} · {image.license}
      {#if preview?.fallback}<span class="why">{preview.fallback}</span>{/if}
      {#if borrowed && src}<span class="why">The line marks this scope’s frame.</span>{/if}
      {#if image.gap}<span class="why">{image.gap}</span>{/if}
    </figcaption>
  {/if}
</figure>

<style>
  figure {
    margin: 0;
  }
  .frame {
    position: relative;
    display: grid;
    place-items: center;
    overflow: hidden;
    border: 1px solid var(--line);
    background: #000;
  }
  /* Centered, and cut off by the box where it is larger. */
  img {
    position: absolute;
    top: 50%;
    left: 50%;
    max-width: none;
    object-fit: contain;
    transform: translate(-50%, -50%);
  }
  .outline {
    position: absolute;
    top: 50%;
    left: 50%;
    border: 2px solid var(--accent);
    box-shadow: 0 0 0 1px #000;
    transform: translate(-50%, -50%);
  }
  figcaption {
    font-size: 0.8rem;
    line-height: 1.4;
    padding-top: 4px;
  }
  .why {
    display: block;
  }
  /* Over the frame drawn on a target's page, which would cross it out. */
  .why-empty {
    position: relative;
    z-index: 1;
    max-width: 80%;
    padding: 8px;
    background: #000;
    text-align: center;
  }
</style>
