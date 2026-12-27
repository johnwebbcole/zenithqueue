<script>
  import { pictureSize } from '../core/pack.js'
  import { readImage } from '../packStore.js'

  /**
   * One target in a scope's frame, or an empty box of that shape. The picture is read from this
   * device once it comes near the screen, and is never brightened (D-28). A picture that reaches
   * past the frame shows only the frame, unless there is an overlay.
   * @type {{
   *   preview: ReturnType<typeof import('../core/pack.js').previewFor>,
   *   saved: boolean,
   *   lacking?: boolean,
   *   source: string,
   *   frame: [number, number],
   *   alt: string,
   *   overlay?: import('svelte').Snippet,
   * }}
   *
   * `saved` says the picture is on this device, `lacking` that the saved pack holds none for it,
   * `source` names where it came from, and `frame` is the scope's width and height in arcminutes.
   * With an `overlay`, the box is a square as wide as the frame's diagonal, so that the frame can be
   * turned over the picture. The overlay covers that square.
   */
  const { preview, saved, lacking = false, source, frame, alt, overlay } = $props()

  const diagonal = $derived(Math.hypot(...frame))

  const file = $derived(saved ? preview?.file : undefined)
  const image = $derived(saved ? preview?.image : undefined)
  // A borrowed picture spans more than the frame, so all of it shows, with the frame drawn on it.
  const borrowed = $derived(preview?.borrowed && !overlay ? image?.covers : undefined)
  const box = $derived(overlay ? /** @type {[number, number]} */ ([diagonal, diagonal]) : (borrowed ?? frame))
  const size = $derived(pictureSize(image?.covers, frame, box))
  // A saved picture that gets replaced by a wider one is read again.
  const wide = $derived(!!image?.covers)

  let near = $state(false)
  let url = $state('')

  /** @param {Element} node */
  function watch(node) {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) near = true
      },
      { rootMargin: '400px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }

  $effect(() => {
    void wide
    if (!near || !file) return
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

<figure>
  <div class="frame" style:aspect-ratio="{box[0]} / {box[1]}" {@attach watch}>
    {#if url}
      <img src={url} {alt} style:width="{size.width}%" style:height="{size.height}%" />
      {#if borrowed}
        <span class="outline" style:width="{(100 * frame[0]) / box[0]}%" style:height="{(100 * frame[1]) / box[1]}%"></span>
      {/if}
    {:else if !image}
      <span class="muted">{lacking ? 'No preview' : 'Preview not saved'}</span>
    {/if}
    {@render overlay?.()}
  </div>
  {#if image}
    <figcaption class="muted">
      Survey data{image.kind === 'broadband' ? ', broadband image' : ''} · {source} · {image.license}
      {#if preview?.fallback}<span class="why">{preview.fallback}</span>{/if}
      {#if borrowed}<span class="why">The line marks this scope’s frame.</span>{/if}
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
</style>
