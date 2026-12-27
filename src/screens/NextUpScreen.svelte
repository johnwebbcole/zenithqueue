<script>
  import NeedsSetup from '../components/NeedsSetup.svelte'
  import NextUpView from '../components/NextUpView.svelte'
  import { loadPicks, nextUp, savePicks, withPick } from '../core/nextUp.js'
  import { choiceFor, maskInUse } from '../core/settings.js'
  import { nightOf } from '../core/sky.js'
  import { tonightAt } from '../core/tonight.js'
  import { planForRig } from '../core/tonightPlan.js'
  import { FILTERS, RIGS } from '../data/gear.js'
  import { targets } from '../previews.svelte.js'
  import { keepAwake } from '../platform/wakeLock.js'
  import { nights, plan, progress, settings } from '../state.svelte.js'

  const REFRESH_MS = 30_000

  let now = $state(new Date())
  const tick = () => (now = new Date())

  $effect(() => {
    const timer = setInterval(tick, REFRESH_MS)
    return () => clearInterval(timer)
  })
  $effect(() => keepAwake())

  const site = $derived(settings.site)
  const mask = $derived(maskInUse(settings))
  // The night going on now, whatever date Tonight was left showing.
  const date = $derived(site ? tonightAt(now, site) : '')
  const rig = $derived(RIGS.find(({ id }) => id === choiceFor(nights.choices, date).rigId))
  const night = $derived(site && date ? nightOf(date, site) : null)
  const hours = $derived(progress())
  const rigPlan = $derived(
    site && mask && rig && night
      ? planForRig(targets(), { site, trees: mask.points, rig, filters: FILTERS, night, progress: hours })
      : null,
  )
  const outing = $derived(rig ? { date, rigId: rig.id } : null)
  let picks = $derived(outing ? loadPicks(localStorage, outing) : [])
  const view = $derived(
    night && rigPlan ? nextUp(now, { night, blocks: rigPlan.blocks }, rigPlan.candidates, picks) : null,
  )

  /** @param {typeof picks} kept */
  function keep(kept) {
    picks = kept
    if (outing) savePicks(localStorage, outing, kept)
    window.scrollTo(0, 0)
  }

  /** @param {string} targetId */
  function pick(targetId) {
    const at = tick()
    if (view) keep(withPick(picks, view, targetId, at))
  }

  function undo() {
    tick()
    keep(picks.slice(0, -1))
  }

  /** Tonight may be showing another date, where choosing a scope would not help here. */
  function showTonight() {
    plan.date = null
    plan.rigId = null
  }
</script>

<!-- A phone that slept may not have run the timer. -->
<svelte:window onfocus={tick} onpageshow={tick} />
<svelte:document onvisibilitychange={tick} />

{#if !site || !mask}
  <NeedsSetup hasSite={!!site} hasTrees={!!mask} to="see what is next" />
{:else if !night}
  <p>It never gets fully dark at {site.name} tonight, so there is nothing to shoot.</p>
{:else if !rig || !view}
  <p>Choose tonight’s scope first.</p>
  <a class="choose" href="#tonight" onclick={showTonight}>Choose a scope on Tonight</a>
{:else}
  <NextUpView
    {view}
    {now}
    targets={targets()}
    filters={FILTERS}
    tz={site.tz}
    minAltDeg={rig.minAltDeg}
    onpick={pick}
    onundo={undo}
  />
{/if}

<style>
  .choose {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 56px;
    padding: 8px 16px;
    border: 2px solid var(--accent);
    border-radius: 8px;
  }
</style>
