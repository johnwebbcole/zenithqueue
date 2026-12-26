<script>
  import { WEIGHTS } from '../core/score.js'

  /** @type {{ score: import('../core/score.js').Score }} */
  const { score } = $props()

  /** @type {[import('../core/score.js').ScorePart, string][]} */
  const names = [
    ['clearTime', 'Clear time'],
    ['frameFit', 'Fit in the frame'],
    ['signal', 'Signal in the filter'],
    ['altitude', 'Altitude'],
    ['project', 'Unfinished project'],
  ]
  // Tenths, so the parts still add up to the whole number shown as the score.
  const points = (/** @type {number} */ n) => String(Number(n.toFixed(1)))
</script>

<dl>
  {#each names as [part, name] (part)}
    <div>
      <dt>
        {name}
        {#if part === 'signal' && !score.rated}<span class="muted">not rated</span>{/if}
      </dt>
      <dd>{points(score.parts[part])} of {WEIGHTS[part]}</dd>
    </div>
  {/each}
</dl>

<style>
  dl {
    max-width: 360px;
    margin: 0 0 12px;
    padding: 4px 12px;
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  div {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 4px 0;
  }
  dd {
    margin: 0;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
</style>
