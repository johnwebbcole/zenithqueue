<script>
  import { tick, untrack } from 'svelte'
  import { addPoint, compassName, forEditing, movePoint, removePoint, treeAltitude } from '../core/horizon.js'
  import { editorLayout, editorTicks, outline, viewShowing } from '../core/horizonChart.js'

  /** @typedef {import('../core/horizon.js').HorizonPoint} HorizonPoint */

  /**
   * @type {{
   *   points: HorizonPoint[],
   *   isNew?: boolean,
   *   onsave: (points: HorizonPoint[] | null) => void,
   *   oncancel: () => void,
   * }}
   * `points` must be a plain copy. `onsave` gets null when nothing was changed, so the original,
   * with all its points, stays as it is.
   */
  const { points, isNew = false, onsave, oncancel } = $props()

  /** A pointer this close to a point or the line, in pixels, means that one. */
  const REACH = 22
  /** A pointer that has gone less than this far, in pixels, is a tap. */
  const SLOP = 6
  const PAN_DEG = 45

  // The line is taken once, as the editing starts.
  const original = untrack(() => points)
  const start = forEditing(original)

  // Replaced whole and never changed in place, so no proxies for the calculations to read through.
  let draft = $state.raw(start)
  /** @type {{ points: HorizonPoint[], selected: number | null }[]} */
  let history = $state.raw([])
  let selected = $state(/** @type {number | null} */ (null))
  let notice = $state('')

  let width = $state(358)
  const layout = $derived(editorLayout(width))
  /** The direction at the left edge of a zoomed chart. It starts looking south. */
  let turned = $state(135)
  const from = $derived(layout.span < 360 ? turned : 0)

  const perDeg = $derived(layout.plotWidth / layout.span)
  const perAlt = $derived(layout.plotHeight / 90)
  const x = (/** @type {number} */ offset) => layout.left + offset * perDeg
  const y = (/** @type {number} */ alt) => layout.top + layout.plotHeight - Math.max(0, alt) * perAlt
  const offsetOf = (/** @type {number} */ az) => (((az - from) % 360) + 360) % 360

  const line = $derived(outline(draft, from, layout.span).map(({ offset, alt }) => `${x(offset)},${y(alt)}`))
  const point = $derived(selected === null ? undefined : draft[selected])
  const round1 = (/** @type {number} */ n) => Math.round(n * 10) / 10
  const describe = (/** @type {HorizonPoint} */ { az, alt }) =>
    `direction ${round1(az)}° (${compassName(az)}), ${round1(alt)}° high`

  const shownAz = $derived(point ? String(round1(point.az)) : '')
  const shownAlt = $derived(point ? String(round1(point.alt)) : '')
  let typedAz = $derived(shownAz)
  let typedAlt = $derived(shownAlt)

  /** @type {HTMLDivElement | undefined} */
  let chart = $state()

  /**
   * Keep a changed line, and remember the one before it for Undo.
   * @param {HorizonPoint[]} next
   * @param {number | null} index  the point to select
   * @param {HorizonPoint[]} [before]
   * @param {number | null} [wasSelected]
   */
  function keep(next, index, before = draft, wasSelected = selected) {
    if (JSON.stringify(next) !== JSON.stringify(before)) {
      history = [...history, { points: before, selected: wasSelected }]
    }
    draft = next
    selected = index
    notice = ''
  }

  function undo() {
    const last = history.at(-1)
    if (!last) return
    history = history.slice(0, -1)
    draft = last.points
    selected = last.selected
    notice = ''
  }

  /** Turn a zoomed chart to where the selected point is. */
  function follow() {
    const now = selected === null ? undefined : draft[selected]
    if (now) turned = viewShowing(from, layout.span, now.az)
  }

  const handle = (/** @type {number} */ index) =>
    chart?.querySelector(`[data-index="${index}"]`) ?? null

  async function focusSelected() {
    await tick()
    if (selected === null) return
    const button = handle(selected)
    if (button instanceof HTMLElement) button.focus({ preventScroll: true })
  }

  function remove() {
    if (selected === null) return
    const next = removePoint(draft, selected)
    keep(next, Math.min(selected, next.length - 1))
    follow()
    focusSelected()
  }

  /** @param {KeyboardEvent} event */
  function key(event) {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      remove()
      return
    }
    const step = event.shiftKey ? 5 : 1
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[event.key]
    if (!by || !point || selected === null) return
    event.preventDefault()
    const [az = 0, alt = 0] = by
    const moved = movePoint(draft, selected, { az: point.az + az, alt: point.alt + alt })
    keep(moved.points, moved.index)
    follow()
    focusSelected()
  }

  /**
   * One finger or mouse button on the chart: dragging a point, or else a tap or a swipe.
   * @type {{ id: number, x: number, y: number, moved: boolean, from: number, index: number | null,
   *   before: HorizonPoint[], selected: number | null } | null}
   */
  let gesture = null

  /** Where an event is within the chart. */
  function at(/** @type {PointerEvent} */ event) {
    const box = chart?.getBoundingClientRect()
    return { x: event.clientX - (box?.left ?? 0), y: event.clientY - (box?.top ?? 0) }
  }

  /** @param {PointerEvent} event */
  function down(event) {
    if (gesture || event.button !== 0) return
    const here = at(event)
    const onHandle = event.target instanceof Element && event.target.closest('[data-index]') !== null
    // Touch areas overlap where points are close, so the nearest point wins, not the top one.
    let index = null
    let nearest = onHandle ? Infinity : REACH
    draft.forEach((each, i) => {
      const offset = offsetOf(each.az)
      if (offset > layout.span) return
      const away = Math.hypot(x(offset) - here.x, y(each.alt) - here.y)
      if (away <= nearest) [index, nearest] = [i, away]
    })
    gesture = { id: event.pointerId, ...here, moved: false, from, index, before: draft, selected }
    if (index === null) return
    event.preventDefault()
    selected = index
    notice = ''
    focusSelected()
  }

  /** @param {PointerEvent} event */
  function move(event) {
    if (!gesture || event.pointerId !== gesture.id) return
    const here = at(event)
    const [dx, dy] = [here.x - gesture.x, here.y - gesture.y]
    gesture.moved ||= Math.hypot(dx, dy) > SLOP
    if (!gesture.moved) return
    if (gesture.index === null) {
      if (layout.span < 360) turned = (((gesture.from - dx / perDeg) % 360) + 360) % 360
      return
    }
    const origin = gesture.before[gesture.index]
    if (!origin) return
    let offset = offsetOf(origin.az) + dx / perDeg
    // A zoomed chart holds the point in view. The whole circle lets it cross north.
    if (layout.span < 360) offset = Math.min(layout.span, Math.max(0, offset))
    const moved = movePoint(gesture.before, gesture.index, {
      az: Math.round(from + offset),
      alt: Math.round(origin.alt - dy / perAlt),
    })
    draft = moved.points
    selected = moved.index
  }

  /** @param {PointerEvent} event */
  function up(event) {
    if (!gesture || event.pointerId !== gesture.id) return
    const { index, moved, before, selected: wasSelected, x: startX, y: startY } = gesture
    gesture = null
    if (index !== null) {
      if (moved) keep(draft, selected, before, wasSelected)
      focusSelected()
      return
    }
    if (moved) return
    const offset = (startX - layout.left) / perDeg
    if (offset < 0 || offset > layout.span) return
    const az = Math.round(from + offset)
    if (Math.abs(y(treeAltitude(draft, az)) - startY) > REACH) return
    const added = addPoint(draft, az)
    keep(added.points, added.index)
    focusSelected()
  }

  /** The browser took the pointer, as to scroll the page. @param {PointerEvent} event */
  function cancelled(event) {
    if (!gesture || event.pointerId !== gesture.id) return
    if (gesture.index !== null) {
      draft = gesture.before
      selected = gesture.selected
    }
    gesture = null
  }

  /**
   * @returns {{ az: number, alt: number } | null} the two fields, or null with the reason shown.
   *   A field left as it was shown keeps the point's own value, which may be finer.
   */
  function typed() {
    const read = (/** @type {string} */ text, /** @type {string} */ shown, /** @type {number | undefined} */ kept) => {
      if (text === shown && kept !== undefined) return kept
      return text.trim() ? Number(text) : NaN
    }
    const az = read(typedAz, shownAz, point?.az)
    const alt = read(typedAlt, shownAlt, point?.alt)
    if (!(az >= 0 && az <= 360)) notice = 'Type a direction from 0 to 360.'
    else if (!((point && typedAlt === shownAlt) || (alt >= 0 && alt <= 90))) notice = 'Type an altitude from 0 to 90.'
    else return { az, alt }
    return null
  }

  /** @param {SubmitEvent} event */
  function set(event) {
    event.preventDefault()
    if (selected === null) return add()
    const pair = typed()
    if (!pair) return
    const moved = movePoint(draft, selected, pair)
    const stopped = Math.abs(((moved.points[moved.index]?.az ?? 0) - pair.az) % 360) > 1e-6
    keep(moved.points, moved.index)
    if (stopped) notice = 'A point can’t pass the ones beside it. To put one there, choose Add point.'
    follow()
  }

  function add() {
    const pair = typed()
    if (!pair) return
    const added = addPoint(draft, pair.az, pair.alt)
    keep(added.points, added.index)
    follow()
  }

  const save = () => onsave(isNew || JSON.stringify(draft) !== JSON.stringify(start) ? draft : null)
</script>

<svelte:window onpointermove={move} onpointerup={up} onpointercancel={cancelled} />

{#if start !== original}
  <p class="muted">
    This mask has {original.length} points. {start.length} are shown, within 0.5° of it. Saving a change keeps only
    those.
  </p>
{/if}
<p class="readout" role="status">
  {point ? `Point: ${describe(point)}` : 'Tap the line to add a point, or drag a point to move it.'}
</p>

{#if layout.span < 360}
  <div class="view">
    <button type="button" class="button" aria-label="Look further left" onclick={() => (turned = (from + 360 - PAN_DEG) % 360)}>◀</button>
    <span class="muted">{Math.round(from)}° to {Math.round((from + layout.span) % 360)}°. Swipe the chart to turn.</span>
    <button type="button" class="button" aria-label="Look further right" onclick={() => (turned = (from + PAN_DEG) % 360)}>▶</button>
  </div>
{/if}

<div bind:clientWidth={width}>
  <!-- svelte-ignore a11y_no_static_element_interactions (the points in it are the buttons) -->
  <div class="chart" bind:this={chart} onpointerdown={down}>
    <svg viewBox="0 0 {layout.width} {layout.height}" aria-hidden="true">
      {#each [0, 30, 60, 90] as alt (alt)}
        <line x1={layout.left} x2={layout.left + layout.plotWidth} y1={y(alt)} y2={y(alt)} class="grid" />
        <text x={layout.left - 24} y={y(alt) + 4} text-anchor="middle">{alt}°</text>
      {/each}
      <polygon points="{x(0)},{y(0)} {line.join(' ')} {x(layout.span)},{y(0)}" class="trees" />
      <polyline points={line.join(' ')} class="line" />
      {#each editorTicks(from, layout.span) as { offset, label } (offset)}
        <text x={x(offset)} y={layout.height - 8} text-anchor="middle">{label}</text>
      {/each}
    </svg>
    {#each draft as each, i (i)}
      {const offset = $derived(offsetOf(each.az))}
      <button
        type="button"
        class={['handle', { selected: i === selected }]}
        data-index={i}
        aria-label="Point at {describe(each)}"
        aria-pressed={i === selected}
        hidden={offset > layout.span}
        style:left="{x(offset)}px"
        style:top="{y(each.alt)}px"
        onfocus={() => (selected = i)}
        onkeydown={key}
      ></button>
    {/each}
  </div>
</div>
<p class="muted">Arrow keys move the selected point by 1°, or 5° with Shift. Delete removes it.</p>

<form onsubmit={set} novalidate>
  <label>Direction <input type="text" inputmode="decimal" autocomplete="off" bind:value={typedAz} /></label>
  <label>Altitude <input type="text" inputmode="decimal" autocomplete="off" bind:value={typedAlt} /></label>
  <div class="actions">
    <button type="submit" class="button" disabled={selected === null}>Set point</button>
    <button type="button" class="button" onclick={add}>Add point</button>
    <button type="button" class="button" disabled={selected === null || draft.length < 2} onclick={remove}>
      Remove point
    </button>
  </div>
</form>
{#if notice}<p class="error" role="alert">{notice}</p>{/if}

<div class="actions finish">
  <button type="button" class="button" disabled={!history.length} onclick={undo}>Undo</button>
  <button type="button" class="button" onclick={oncancel}>Cancel</button>
  <button type="button" class="button save" onclick={save}>Save</button>
</div>

<style>
  .readout {
    /* Room for two lines, so the chart doesn't move as a point is dragged. */
    min-height: 3em;
    margin: 8px 0;
  }
  .view {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    text-align: center;
  }
  .view button {
    min-width: 44px;
    min-height: 44px;
  }
  .chart {
    position: relative;
    /* Swiping up or down scrolls the page. Across is for turning the view. */
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  .line {
    fill: none;
    stroke: var(--text);
    stroke-width: 1.5;
  }
  .handle {
    position: absolute;
    width: 44px;
    height: 44px;
    margin: -22px 0 0 -22px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    cursor: grab;
    /* A drag that starts on a point never scrolls. */
    touch-action: none;
  }
  .handle[hidden] {
    display: none;
  }
  .handle::after {
    content: '';
    position: absolute;
    inset: 17px;
    border-radius: 50%;
    background: var(--bg);
    border: 2px solid var(--text);
  }
  .handle.selected {
    z-index: 1;
  }
  .handle.selected::after {
    inset: 14px;
    background: var(--accent);
    border-color: var(--accent);
  }
  form {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 12px;
  }
  label {
    display: grid;
    width: 110px;
  }
  input {
    font: inherit;
    width: 100%;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 9px 12px;
  }
  form .button,
  .finish .button {
    min-height: 44px;
  }
  .finish {
    margin-top: 16px;
    padding-top: 16px;
    border-top: 1px solid var(--line);
  }
  .save {
    margin-left: auto;
  }
  button.save {
    background: var(--accent);
    color: var(--bg);
  }
</style>
