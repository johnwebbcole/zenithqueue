<script>
  import { nextUp } from '../core/nextUp.js'
  import { planAfter } from '../core/replan.js'
  import { nightOf } from '../core/sky.js'
  import { SEEING, suggestRig, suggestionLine } from '../core/suggest.js'
  import { MIN_WINDOW_MINUTES, clockTime, eveningName, tonightAt } from '../core/tonight.js'
  import { moonUp, planForRigs } from '../core/tonightPlan.js'
  import { targets } from '../previews.svelte.js'
  import CopyPlan from './CopyPlan.svelte'
  import NightTimeline from './NightTimeline.svelte'

  /**
   * @type {{
   *   site: import('../core/sky.js').Site,
   *   trees: import('../core/horizon.js').HorizonPoint[],
   *   rigs: import('../core/gear.js').Rig[],
   *   filters: import('../core/gear.js').Filter[],
   *   date: string,
   *   choice: import('../core/settings.js').Choice,
   *   onchoose: (changes: Partial<import('../core/settings.js').Choice>) => void,
   *   drop?: import('../core/forecast.js').Drop,
   *   forecast?: import('svelte').Snippet,
   *   subSec: number,
   *   onsubsec: (subSec: number) => void,
   *   angleFor?: (rigId: string, targetId: string) => number | undefined,
   *   progress?: Record<string, import('../core/score.js').Progress>,
   *   changes?: import('../core/nextUp.js').Change[],
   *   allowances?: import('../core/overhead.js').Allowances,
   *   now?: Date,
   * }}
   *
   * `changes` are those made on Next up to the chosen scope's night. `drop` is what to count its frames
   * with, and `forecast` the choice to use one.
   */
  const {
    site,
    trees,
    rigs,
    filters,
    date,
    choice,
    onchoose,
    drop = { dropC: 0, dropNote: '' },
    forecast,
    subSec,
    onsubsec,
    angleFor,
    progress,
    changes = [],
    allowances,
    now = new Date(),
  } = $props()

  const uid = $props.id()

  const night = $derived(date ? nightOf(date, site) : null)
  /** The date to name, or null for tonight. */
  const otherDate = $derived(date === tonightAt(now, site) ? null : date)
  const plans = $derived(night ? planForRigs(targets(), rigs, { site, trees, filters, night, progress }) : [])
  const chosen = $derived(plans.find(({ rig }) => rig.id === choice.rigId))
  // What Next up shows is what is copied, so both start from the same replan.
  const planned = $derived(chosen && night ? planAfter(changes, { ...chosen, night }) : null)
  const current = $derived(
    chosen && night && planned ? nextUp(now, { night, blocks: planned.blocks }, chosen.candidates, changes).current : null,
  )
  const byHand = $derived(current?.manual ? targets().find(({ id }) => id === current.targetId) : null)
  const suggestion = $derived(suggestRig(plans, choice.seeing))
  /** The suggested scope goes first, so it is on top on a phone. */
  const ordered = $derived(plans.toSorted((a, b) => +(b.rig.id === suggestion?.rigId) - +(a.rig.id === suggestion?.rigId)))
  const moon = $derived(chosen && night ? moonUp(night, site) : null)

  const seeingNames = { steady: 'Steady', average: 'Average', poor: 'Poor' }
  const nothing = `no target can be shot for ${MIN_WINDOW_MINUTES} minutes in one stretch, away from the trees and the moon`
  /** Whether a target was clear for long enough and still left out of a plan (D-47). */
  const leavesOut = (/** @type {import('../core/tonightPlan.js').RigPlan} */ { candidates }) =>
    candidates.some(({ tooSmall }) => tooSmall)
</script>

{#snippet key()}
  <p class="key muted">
    <span class="swatch pale"></span>Clear to shoot
    <span class="swatch solid"></span>Planned, the first 10 minutes of each turn for setup
    <span class="swatch flip"></span>Meridian flip
  </p>
{/snippet}

{#if !date}
  <p>Choose a date.</p>
{:else if !night}
  <p>It never gets fully dark at {site.name} on that date, so there is nothing to plan.</p>
{:else if chosen && planned}
  <h2>{chosen.rig.name}</h2>
  <p><button type="button" class="button" onclick={() => onchoose({ rigId: null })}>Change scope</button></p>
  {#if planned.from}
    <p role="status">
      <strong>Replanned at {clockTime(planned.from, site.tz)}</strong> on <a href="#next">Next up</a>. This is the plan
      from then on.
    </p>
  {/if}
  {#if byHand}
    <p role="status">
      <strong>Next up shows {byHand.names[0]}</strong>, chosen by hand, and this plan doesn’t. To plan around it,
      choose Replan from now on <a href="#next">Next up</a>.
    </p>
  {/if}
  {#if planned.blocks.length}
    {@render key()}
    <NightTimeline plan={{ ...chosen, blocks: planned.blocks }} {filters} {night} tz={site.tz} detail={moon ? { site, trees, moon } : undefined} />
    <CopyPlan
      blocks={planned.blocks}
      from={planned.from}
      {allowances}
      targets={targets()}
      rig={chosen.rig}
      {filters}
      tz={site.tz}
      {subSec}
      {...drop}
      {forecast}
      {onsubsec}
      ondrop={(dropC) => onchoose({ dropC })}
      angleFor={(targetId) => angleFor?.(chosen.rig.id, targetId)}
    />
  {:else if planned.from}
    <p>Nothing fits in the rest of the night.</p>
  {:else}
    <p>
      Nothing to plan with this scope: {nothing}.
      {#if leavesOut(chosen)}Targets too small for this scope are left out.{/if}
    </p>
  {/if}
{:else}
  <div class="choices">
    <fieldset>
      <legend>Seeing {otherDate ? `on ${eveningName(otherDate)}` : 'tonight'}</legend>
      {#each SEEING as seeing (seeing)}
        <label>
          <input
            type="radio"
            name="{uid}-seeing"
            value={seeing}
            checked={seeing === choice.seeing}
            onchange={() => onchoose({ seeing })}
          />{seeingNames[seeing]}
        </label>
      {/each}
    </fieldset>
  </div>
  {#if suggestion}
    <p class="suggestion" role="status">{suggestionLine(suggestion, plans, otherDate)}</p>
    <p class="muted">
      Each bar runs from full dark at {clockTime(night.start, site.tz)} to dawn at {clockTime(night.end, site.tz)},
      {site.name} time.
    </p>
    {@render key()}
    <div class="plans">
      {#each ordered as plan (plan.rig.id)}
        <section aria-labelledby="{uid}-{plan.rig.id}">
          <h2 id="{uid}-{plan.rig.id}">
            {plan.rig.name}
            {#if plan.rig.id === suggestion.rigId}<span class="badge">Suggested</span>{/if}
          </h2>
          {#if plan.blocks.length}
            <NightTimeline {plan} {filters} {night} tz={site.tz} />
          {:else}
            <p>
              Nothing to plan: {nothing}.
              {#if leavesOut(plan)}Targets too small for this scope are left out.{/if}
            </p>
          {/if}
          <button type="button" class="button" onclick={() => onchoose({ rigId: plan.rig.id })}>
            Set up {plan.rig.name}
          </button>
        </section>
      {/each}
    </div>
  {:else}
    <p>
      There is nothing to plan for any scope on that date: {nothing}.
      {#if plans.some(leavesOut)}Targets too small for a scope are left out.{/if}
    </p>
  {/if}
{/if}

<style>
  .choices {
    margin-top: 12px;
  }
  .suggestion {
    font-size: 1.15rem;
    font-weight: 650;
  }
  .plans {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(320px, 100%), 1fr));
    gap: 16px;
  }
  section {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 0 12px 12px;
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  section h2 {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-top: 12px;
  }
  section button {
    margin-top: auto;
  }
  .badge {
    padding: 0 8px;
    border: 1px solid var(--accent);
    border-radius: 999px;
    color: var(--accent);
    font-size: 0.8rem;
    font-weight: 500;
  }
  .key {
    font-size: 0.85rem;
  }
  .swatch {
    display: inline-block;
    width: 20px;
    height: 10px;
    margin-right: 6px;
    border-radius: 3px;
    background: var(--accent);
  }
  .solid {
    margin-left: 12px;
  }
  .flip {
    width: 3px;
    height: 14px;
    margin-left: 12px;
    border-radius: 0;
    background: var(--text);
    vertical-align: middle;
  }
  .pale {
    opacity: 0.3;
  }
</style>
