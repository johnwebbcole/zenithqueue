<script>
  import { compassName } from '../core/horizon.js'
  import { describeNoCheck, describeNoLaterCheck, describeShift } from '../core/traceSession.js'
  import TraceStrip from './TraceStrip.svelte'

  /**
   * The check of north on the moon or a bright star (D-46): what to check on, then what a mark of it
   * would do. It covers the camera, at the end of a trace and on a saved tree line.
   * @type {{
   *   proposal: import('../core/traceSession.js').Proposal | null,
   *   objects: import('../core/brightObjects.js').BrightObject[],
   *   why: import('../core/traceSession.js').NoCheck,
   *   later: boolean,
   *   dots: boolean,
   *   send: (event: import('../core/traceSession.js').TraceEvent) => void,
   * }}
   * With no `proposal` it lists `objects`, or says `why` there are none. `later` is a saved tree line,
   * which has no **Skip**. `dots` marks each point of the proposed line.
   */
  const { proposal, objects, why, later, dots, send } = $props()
</script>

{#if proposal}
  <div class="sheet" role="group" aria-label="The north check">
    <p>{describeShift(proposal.shift, proposal.name)}</p>
    {#if proposal.large}
      <p>
        <strong>That is a long way. {proposal.kind === 'moon' ? 'Was the moon in the crosshair?' : 'Is it the right star?'}</strong>
      </p>
    {/if}
    <TraceStrip points={proposal.points} marks={dots ? proposal.points : []} heading={null} />
    <div class="actions">
      <button type="button" class="button" onclick={() => send({ type: 'retry' })}>Mark it again</button>
      <button type="button" class="button" onclick={() => send({ type: 'back' })}>Choose another</button>
      <button type="button" class={['button', { main: !proposal.large }]} onclick={() => send({ type: 'accept' })}>Save</button>
    </div>
  </div>
{:else}
  <div class="sheet">
    {#if later}
      <p>Point at one of these, and the tree line turns to match. It is ready to use as it is, so you can also choose Cancel.</p>
    {:else}
      <p>
        Your tree line is complete. Choose <strong>Skip</strong> to save it with north from the compass. If you like,
        point at one of these first, and the line turns to match.
      </p>
      <button type="button" class="button main" onclick={() => send({ type: 'skip' })}>Skip</button>
    {/if}
    <ul>
      {#each objects as object (object.id)}
        <li>
          <button type="button" class="button" onclick={() => send({ type: 'choose', id: object.id })}>
            {object.name}: {compassName(object.az)}, {Math.round(object.alt)}° high
          </button>
        </li>
      {:else}
        <li>{later ? describeNoLaterCheck(why) : describeNoCheck(why)}</li>
      {/each}
    </ul>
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
  ul {
    display: grid;
    gap: 8px;
    margin: 16px 0 0;
    padding: 0;
    list-style: none;
  }
  li .button {
    width: 100%;
    text-align: left;
  }
</style>
