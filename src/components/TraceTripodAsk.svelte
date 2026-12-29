<script>
  import { cutOff, describeDrift, describeGap } from '../core/traceSession.js'
  import { describeCutOff, describeMoved } from '../core/tripod.js'

  /**
   * What a trace on a tripod stops to ask: north was lost, the compass moved too far, or trees were
   * left out of the picture. It covers the camera.
   * @type {{
   *   session: import('../core/traceSession.js').TraceSession,
   *   canFinish: boolean,
   *   gaps: { from: number, to: number }[],
   *   send: (event: import('../core/traceSession.js').TraceEvent) => void,
   * }}
   */
  const { session, canFinish, gaps, send } = $props()

  const tripod = $derived(session.tripod)
  const cut = $derived(cutOff(session))
  const finish = (/** @type {'finish' | 'finish-anyway' | 'keep-drift'} */ type) => send({ type, date: new Date() })
</script>

{#if session.step === 'find-north'}
  <div class="sheet" role="group" aria-label="North was lost">
    <p class="large"><strong>North was lost</strong></p>
    <p>This phone finds north lying flat, so it can’t find it again on the tripod. Take it off and start over.</p>
    <div class="actions">
      {#if canFinish}
        <button type="button" class="button" onclick={() => finish('finish')}>Finish with what it has</button>
      {/if}
      <button type="button" class="button main" onclick={() => send({ type: 'start-over' })}>Start over</button>
    </div>
  </div>
{:else if tripod?.moved}
  <div class="sheet" role="group" aria-label="The compass moved">
    <p class="large"><strong>{describeMoved(tripod.moved)}</strong></p>
    <p>That is too much to spread over the turn. Trace again, away from metal if you can, or keep it as it is.</p>
    {#if tripod.mustLieFlat}<p>To trace again, this phone must come off the tripod to find north.</p>{/if}
    <div class="actions">
      <button type="button" class="button" onclick={() => finish('keep-drift')}>Keep it</button>
      <button type="button" class="button main" onclick={() => send({ type: 'trace-again' })}>Trace again</button>
    </div>
  </div>
{:else if cut}
  <div class="sheet" role="group" aria-label="Trees out of the picture">
    <p class="large"><strong>{describeCutOff(cut)[0]}</strong></p>
    <p>{describeCutOff(cut)[1]} What it has so far is kept.</p>
    {#if tripod?.drift}<p>{describeDrift(tripod.drift)}</p>{/if}
    {#if gaps.length}
      <p>If you finish now, the line runs straight across these:</p>
      {#each gaps as gap (gap.from)}<p>{describeGap(gap)}</p>{/each}
    {:else}
      <p>If you finish now, the line runs straight across there.</p>
    {/if}
    <div class="actions">
      <button type="button" class="button" onclick={() => finish('finish-anyway')}>Finish anyway</button>
      <button type="button" class="button main" onclick={() => send({ type: 'next-round' })}>Go round again</button>
    </div>
  </div>
{/if}

<style>
  .sheet {
    position: absolute;
    inset: 0;
    overflow-y: auto;
    padding: 8px max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom))
      max(16px, env(safe-area-inset-left));
    background: var(--bg);
  }
  .large {
    font-size: 1.5rem;
    line-height: 1.25;
  }
  .actions {
    margin-top: 16px;
  }
  .button {
    min-height: 44px;
  }
  button.main {
    background: var(--accent);
    color: var(--bg);
  }
</style>
