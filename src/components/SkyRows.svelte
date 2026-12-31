<script>
  import { textFits } from '../core/altitudeChart.js'

  /**
   * What the sky does hour by hour, under a chart of the same night: a row for each thing, with its
   * words and then a strip of cells on the chart's time axis. It fills its parent, which must be as
   * wide as the plot and start where it does.
   * @type {{ rows: import('../core/forecast.js').SkyRow[], width: number }}
   *
   * `width` is the plot's, in CSS pixels.
   */
  const { rows, width } = $props()

  const percent = (/** @type {number} */ share) => `${Number((100 * share).toFixed(3))}%`
</script>

{#each rows as { label, cells, summary } (label)}
  <div class="sky" data-sky={label}>
    <p><strong>{label}</strong> <span class="muted">{summary}</span></p>
    {#if cells.length}
      <!-- The words above say the same to a screen reader. -->
      <div class="strip" aria-hidden="true">
        {#each cells as { from, to, text, band } (from)}
          <span class="cell {band ?? 'none'}" style="left: {percent(from)}; width: {percent(to - from)}"
            >{textFits(text, to - from, width) ? text : ''}</span
          >
        {/each}
      </div>
    {/if}
  </div>
{/each}

<style>
  .sky {
    margin-top: 6px;
  }
  p {
    margin: 0;
    font-size: 0.8rem;
    line-height: 1.4;
  }
  strong {
    font-weight: 600;
  }
  .strip {
    position: relative;
    height: 20px;
    margin-top: 2px;
  }
  .cell {
    position: absolute;
    height: 100%;
    /* A gap in the page's color, so that equal neighbors still read as hours. */
    border-right: 1px solid var(--bg);
    font-size: 11px;
    line-height: 20px;
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
  }
  /* Dark blue for a dark clear sky and pale for a bright one, as astronomers' sky charts have it. */
  .good {
    background: #1f4580;
    color: #fff;
  }
  .fair {
    background: #54708f;
    color: #fff;
  }
  .poor {
    background: #c3cad4;
    color: #0b0d12;
  }
  /* Striped, since it isn't a step on the row's scale. */
  .cloudy {
    background: repeating-linear-gradient(135deg, #c3cad4 0 3px, #7f8a99 3px 6px);
  }
  .none {
    border: 1px dashed var(--line);
  }
</style>
