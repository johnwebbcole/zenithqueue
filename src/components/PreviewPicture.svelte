<script>
  import { readImage } from '../packStore.js'

  /**
   * One target in a scope's frame, or an empty box of that shape. The picture is read from this
   * device once it comes near the screen, and is never cropped or brightened (D-28).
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
   * `source` names where it came from, and `frame` is the scope's width and height in any unit.
   * With an `overlay`, the box is a square as wide as the frame's diagonal, so that the frame can be
   * turned over the picture. The overlay covers that square.
   */
  const { preview, saved, lacking = false, source, frame, alt, overlay } = $props()

  const diagonal = $derived(Math.hypot(...frame))

  const file = $derived(saved ? preview?.file : undefined)
  const image = $derived(saved ? preview?.image : undefined)
  const shape = $derived(
    overlay ? '1' : image ? `${image.width} / ${image.height}` : `${frame[0]} / ${frame[1]}`,
  )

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
  <div class="frame" style:aspect-ratio={shape} {@attach watch}>
    {#if url}
      <img
        src={url}
        {alt}
        style:width={overlay ? `${(100 * frame[0]) / diagonal}%` : undefined}
        style:height={overlay ? `${(100 * frame[1]) / diagonal}%` : undefined}
      />
    {:else if !image}
      <span class="muted">{lacking ? 'No preview' : 'Preview not saved'}</span>
    {/if}
    {@render overlay?.()}
  </div>
  {#if image}
    <figcaption class="muted">
      Survey data{image.kind === 'broadband' ? ', broadband image' : ''} · {source} · {image.license}
      {#if preview?.fallback}<span class="why">{preview.fallback}</span>{/if}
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
  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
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
