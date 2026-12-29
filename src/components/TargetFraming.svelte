<script>
  import { astrobinSearch } from '../core/astrobin.js'
  import { frameCorners, normalizeAngle, suggestedAngle } from '../core/framing.js'
  import { frameArcmin, wheelOf } from '../core/gear.js'
  import { coversTurns, creditsFor, emptyText, gearPreview } from '../core/pack.js'
  import { bestFilter } from '../core/score.js'
  import ImageCredits from './ImageCredits.svelte'
  import OwnImages from './OwnImages.svelte'
  import PreviewPicture from './PreviewPicture.svelte'

  /**
   * One target in a scope's frame: the picture through a chosen filter, with the frame turned over
   * it, beside the person's own images (D-11, D-34).
   * @type {{
   *   target: import('../core/target.js').Target,
   *   rig: import('../core/gear.js').Rig,
   *   filters: import('../core/gear.js').Filter[],
   *   pack?: import('../core/pack.js').Pack | null,
   *   sizes?: ReadonlyMap<string, number>,
   *   server?: import('../core/pack.js').ServerState,
   *   chosen?: number,
   *   onangle?: (angle: number | null) => void,
   *   children?: import('svelte').Snippet,
   * }}
   *
   * `pack` is the preview pack shown, `sizes` the images of it on this device, and `server` how the
   * server answered for its own. `chosen` is the
   * camera angle saved for this target and scope, and `onangle` saves one, or null to forget it.
   * `children` goes between the framing and the picture credits.
   */
  const {
    target,
    rig,
    filters,
    pack = null,
    sizes = new Map(),
    server = 'answered',
    chosen,
    onangle = () => {},
    children,
  } = $props()

  const uid = $props.id()
  const name = $derived(target.names[0] ?? target.id)
  const frame = $derived(frameArcmin(rig))
  const diagonal = $derived(Math.hypot(...frame))
  // A filter that passes nothing is a cover, not a choice.
  const wheel = $derived(wheelOf(rig, filters).filter(({ passes }) => passes.length))
  const best = $derived(bestFilter(target, wheel))
  let filterId = $derived(best?.id ?? wheel[0]?.id ?? '')
  const filter = $derived(wheel.find(({ id }) => id === filterId))

  const preview = $derived(filter ? gearPreview(pack, target.id, rig, filter, sizes) : null)
  const saved = $derived(!!preview && sizes.has(preview.file))
  const source = $derived(preview ? (pack?.sources[preview.image.source]?.name ?? preview.image.source) : '')

  const whole = (/** @type {number} */ degrees) => normalizeAngle(Math.round(degrees))
  const suggested = $derived.by(() => {
    const angle = suggestedAngle(target, frame)
    return angle === null ? null : whole(angle)
  })
  // Follows the slider as it moves, and is saved when it is let go.
  let angle = $derived(chosen ?? suggested ?? 0)

  // North is up and east is left, as in the picture.
  const corners = $derived(frameCorners(target, frame, angle).map(({ east, north }) => [-east, -north]))
  const points = $derived(corners.map((corner) => corner.join(',')).join(' '))
  /** A mark from the middle of the frame's top edge inwards, to tell which way up the camera is. */
  const top = $derived.by(() => {
    const [[x1 = 0, y1 = 0] = [], [x2 = 0, y2 = 0] = []] = corners
    const [x, y] = [(x1 + x2) / 2, (y1 + y2) / 2]
    return { x1: x, y1: y, x2: x * 0.8, y2: y * 0.8 }
  })

  /** @param {Event & { currentTarget: HTMLInputElement }} event */
  function type({ currentTarget: input }) {
    const typed = input.value.trim() === '' ? NaN : Number(input.value)
    if (Number.isFinite(typed)) {
      angle = whole(typed)
      onangle(angle)
    }
    input.value = String(angle)
  }

  function suggest() {
    angle = suggested ?? 0
    onangle(null)
  }
</script>

{#snippet turned()}
  <svg viewBox="{-diagonal / 2} {-diagonal / 2} {diagonal} {diagonal}" role="img" aria-label="Frame at {angle}°">
    {#each ['under', 'over'] as layer (layer)}
      <g class={layer}>
        <polygon {points} />
        <line {...top} />
      </g>
    {/each}
  </svg>
{/snippet}

<div class="framing">
  <section aria-labelledby="framing">
    <h2 id="framing" tabindex="-1">Framing</h2>
    <PreviewPicture
      {preview}
      {saved}
      missing={emptyText(pack, server)}
      {source}
      {frame}
      alt="{name} as framed by the {rig.name}"
      overlay={turned}
    />
    <p class="muted">
      North is up and east is left. The mark is the top of the frame.
      {#if preview && !coversTurns(preview?.image.covers, frame)}
        {preview?.borrowed ? 'The picture doesn’t reach every angle of the frame.' : 'The picture covers only the frame at 0°.'}
      {/if}
    </p>

    <label class="field">
      Picture through
      <select bind:value={filterId}>
        {#each wheel as { id, name: filterName } (id)}
          <option value={id}>{filterName}{id === best?.id ? ' (suits it best)' : ''}</option>
        {/each}
      </select>
    </label>

    <label class="field" for="{uid}-slider">Camera angle, degrees</label>
    <div class="angle">
      <input
        id="{uid}-slider"
        type="range"
        min="0"
        max="179"
        step="1"
        value={angle}
        oninput={(event) => (angle = Number(event.currentTarget.value))}
        onchange={(event) => onangle(Number(event.currentTarget.value))}
      />
      <input type="number" inputmode="numeric" step="any" value={angle} aria-label="Type the angle" onchange={type} />
    </div>
    <p>
      <strong>{angle}°</strong> is where the top of the frame points, from north through east. Match it after the first
      plate solve. {angle + 180}° frames the same sky.
    </p>
    <p class="muted">
      {#if suggested !== null}
        {suggested}° lays the frame’s long side along the target’s.
      {:else if target.sizeArcmin[0] === target.sizeArcmin[1]}
        It is round, so no angle suits it better than another.
      {:else}
        No angle is on record for it, so none is suggested.
      {/if}
    </p>
    {#if chosen !== undefined}
      <p>
        Saved for the {rig.name}.
        <button type="button" class="button" onclick={suggest}>Forget it</button>
      </p>
    {/if}

    <p>
      <a href={astrobinSearch(name, filter?.search ?? filter?.name)} target="_blank" rel="noreferrer">
        See others’ images on AstroBin
      </a>
      <span class="muted">(needs a connection)</span>
    </p>
  </section>

  <OwnImages targetId={target.id} {name} />
</div>

{@render children?.()}

{#if pack && preview}<ImageCredits credits={creditsFor(pack, [preview.file])} />{/if}

<style>
  .framing {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 0 24px;
    margin-top: 32px;
  }
  .framing > :global(section) {
    flex: 1 1 320px;
    min-width: 0;
    max-width: 520px;
  }
  h2 {
    margin-top: 0;
  }
  svg {
    position: absolute;
    inset: 0;
    height: 100%;
    fill: none;
  }
  polygon,
  line {
    vector-effect: non-scaling-stroke;
  }
  .under {
    stroke: #000;
    stroke-width: 5;
  }
  .over {
    stroke: var(--accent);
    stroke-width: 2;
  }
  .field {
    display: block;
    margin-top: 12px;
  }
  select,
  input[type='number'] {
    min-height: 44px;
    padding: 8px 12px;
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  select {
    display: block;
    width: 100%;
  }
  .angle {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  input[type='range'] {
    flex: 1;
    min-width: 0;
    height: 44px;
    accent-color: var(--accent);
  }
  input[type='number'] {
    width: 6rem;
  }
  button {
    min-height: 44px;
    margin-left: 8px;
  }
</style>
