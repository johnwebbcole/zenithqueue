<script>
  import { compassName } from '../core/horizon.js'
  import { wrap360 } from '../core/trace.js'
  import { leanOf, turnWanted } from '../core/tripod.js'

  /**
   * What to do now with the phone on a tripod, large enough to read at arm's length, beside a bubble,
   * an arrow or a ring.
   * @type {{
   *   session: import('../core/traceSession.js').TraceSession,
   *   guide: import('../core/tripod.js').Guide,
   *   missing: { from: number, to: number }[],
   *   covered: number,
   * }}
   * `missing` is the stretches still to be swept, and `covered` how many degrees are done.
   */
  const { session, guide, missing, covered } = $props()

  /** Where the bubble meets the end of its tube, in degrees. */
  const MOST_LEAN = 8

  const lean = $derived(session.step === 'level' ? leanOf(session.recent) : null)
  /** To the high side, as a real one goes. */
  const bubble = $derived((-34 * Math.max(-MOST_LEAN, Math.min(MOST_LEAN, lean ?? 0))) / MOST_LEAN)
  const turn = $derived(turnWanted(session))
  const round = $derived(session.step === 'sweep' || session.step === 'mark' || session.step === 'close')
  const heading = $derived(session.recent.at(-1)?.heading ?? null)

  /** @param {number} az @param {number} r */
  const at = (az, r) => `${(r * Math.sin((az * Math.PI) / 180)).toFixed(2)} ${(-r * Math.cos((az * Math.PI) / 180)).toFixed(2)}`
  /** The missing stretches, drawn over a whole ring. One of the whole circle is two halves. */
  const arcs = $derived(
    missing
      .flatMap(({ from, to }) => {
        const span = wrap360(to - from) || 360
        return span > 180 ? [{ from, span: 180 }, { from: from + 180, span: span - 180 }] : [{ from, span }]
      })
      .map(({ from, span }) => `M${at(from, 38)}A38 38 0 0 1 ${at(from + span, 38)}`),
  )
</script>

<div class="guide">
  {#if session.step === 'level' && lean !== null}
    <svg class="picture" viewBox="-48 -48 96 96" aria-hidden="true">
      <rect class="tube" x="-46" y="-14" width="92" height="28" rx="14" />
      <circle class={['bubble', { level: guide.figure === 'Level' }]} cx={bubble} r="10" />
      <path class="ends" d="M-13 -14V14M13 -14V14" />
    </svg>
  {:else if turn !== null}
    <svg class="picture" viewBox="-48 -48 96 96" aria-hidden="true">
      <circle class="dial" r="44" />
      <path class="arrow" transform="rotate({turn})" d="M0 -36L16 -8H6V30H-6V-8H-16Z" />
    </svg>
  {:else if round}
    <svg
      class="picture"
      viewBox="-48 -48 96 96"
      role="img"
      aria-label="{covered}° of 360° done{heading === null ? '' : `, now facing ${compassName(heading)}`}"
    >
      <circle class="ring" r="38" />
      {#each arcs as d, i (i)}<path class="blank" {d} />{/each}
      {#if heading !== null}<path class="now" transform="rotate({heading})" d="M0 -47V-29" />{/if}
      <text y="6" text-anchor="middle">{covered}°</text>
    </svg>
  {/if}
  <div>
    {#if guide.figure}<p class="figure">{guide.figure}</p>{/if}
    <p class="what" role="status">{guide.title}</p>
    {#if guide.detail}<p class="detail">{guide.detail}</p>{/if}
  </div>
</div>

<style>
  .guide {
    display: flex;
    align-items: center;
    gap: 14px;
    /* So that the picture doesn't jump as the words change. */
    min-height: 116px;
  }
  .guide > div {
    flex: 1;
    min-width: 0;
  }
  p {
    margin: 0;
  }
  .figure {
    color: var(--accent);
    font-size: 1.75rem;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
    line-height: 1.15;
  }
  .what {
    font-size: 1.35rem;
    font-weight: 650;
    line-height: 1.2;
  }
  .detail {
    margin-top: 4px;
    line-height: 1.3;
  }
  .picture {
    flex: 0 0 96px;
    width: 96px;
  }
  .tube {
    fill: #000;
    stroke: var(--line);
    stroke-width: 2;
  }
  .bubble {
    fill: var(--muted);
  }
  .bubble.level {
    fill: var(--accent);
  }
  .ends {
    stroke: var(--text);
    stroke-width: 2;
  }
  .dial {
    fill: none;
    stroke: var(--line);
    stroke-width: 2;
  }
  .arrow {
    fill: var(--accent);
  }
  .ring {
    fill: none;
    stroke: var(--accent);
    stroke-width: 12;
  }
  /* Told from what is done by being thin, not by color. */
  .blank {
    fill: none;
    stroke: var(--bg);
    stroke-width: 13;
  }
  .now {
    stroke: var(--text);
    stroke-width: 4;
  }
  .picture text {
    fill: var(--text);
    font-size: 20px;
    font-weight: 650;
  }
</style>
