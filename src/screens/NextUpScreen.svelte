<script>
  import NeedsSetup from '../components/NeedsSetup.svelte'
  import NextUpView from '../components/NextUpView.svelte'
  import { raiseTrees } from '../core/horizon.js'
  import { canReplan, loadChanges, nextUp, saveChanges, withPick, withReplan, withoutLast } from '../core/nextUp.js'
  import { planAfter, whatChanged } from '../core/replan.js'
  import { choiceFor, maskInUse, replaceMask } from '../core/settings.js'
  import { altAz, nightOf } from '../core/sky.js'
  import { tonightAt } from '../core/tonight.js'
  import { planForRig } from '../core/tonightPlan.js'
  import { targets } from '../previews.svelte.js'
  import { keepAwake } from '../platform/wakeLock.js'
  import { correction, gear, nights, plan, progress, settings } from '../state.svelte.js'

  const REFRESH_MS = 30_000
  /** A second tap would land on whatever the new plan puts up, and undo can't reach past it. */
  const REST_MS = 2000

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
  const filters = $derived(gear().filters)
  const hasScope = $derived(gear().rigs.length > 0)
  const rig = $derived(gear().rigs.find(({ id }) => id === choiceFor(nights.choices, date).rigId))
  const night = $derived(site && date ? nightOf(date, site) : null)
  const hours = $derived(progress())
  const rigPlan = $derived(
    site && mask && rig && night
      ? planForRig(targets(), { site, trees: mask.points, rig, filters, night, progress: hours })
      : null,
  )
  const outing = $derived(rig ? { date, rigId: rig.id } : null)
  let changes = $derived(outing ? loadChanges(localStorage, outing) : [])
  // Hit the trees changes the candidates, so a replan is worked out again with the new trees, still
  // from the time it was made.
  const planned = $derived(night && rigPlan ? planAfter(changes, { ...rigPlan, night }) : null)
  const view = $derived(
    night && rigPlan && planned ? nextUp(now, { night, blocks: planned.blocks }, rigPlan.candidates, changes) : null,
  )
  const replan = $derived(
    planned?.from && planned.earlier
      ? { from: planned.from, notKept: planned.notKept, ...whatChanged(planned.earlier, planned.blocks, planned.from) }
      : null,
  )

  // What the last Hit the trees did, for as long as that mask is still as it left it.
  const hit = $derived(
    correction.last &&
      correction.last.maskId === mask?.id &&
      JSON.stringify(correction.last.after) === JSON.stringify(mask.points)
      ? correction.last
      : null,
  )

  let resting = $state(false)
  $effect(() => {
    if (!resting) return
    const timer = setTimeout(() => (resting = false), REST_MS)
    return () => clearTimeout(timer)
  })

  /** @param {import('../core/horizon.js').HorizonPoint[]} points  for the mask in use (D-25) */
  function setTrees(points) {
    if (mask) settings.horizons = replaceMask($state.snapshot(settings), mask.id, points).horizons
  }

  function hitTrees() {
    const shown = view?.current?.targetId
    const target = targets().find(({ id }) => id === shown)
    if (!target || !site || !mask) return
    const at = tick()
    const { az, alt } = altAz(target, site, at)
    if (alt <= 0) return
    const before = $state.snapshot(mask.points)
    const after = raiseTrees(before, az, alt)
    correction.last = { targetId: target.id, at, maskId: mask.id, az, alt, raised: after !== before, before, after }
    setTrees(after)
    resting = true
  }

  function unhitTrees() {
    if (hit) setTrees($state.snapshot(hit.before))
    correction.last = null
  }

  /** @param {typeof changes} kept */
  function keep(kept) {
    // Undo of the trees lasts only until the next change.
    correction.last = null
    changes = kept
    if (outing) saveChanges(localStorage, outing, kept)
    window.scrollTo(0, 0)
  }

  /** @param {string} targetId */
  function pick(targetId) {
    const at = tick()
    if (view) keep(withPick(changes, view, targetId, at))
  }

  function replanNow() {
    const at = tick()
    // The night may have ended while the phone slept.
    if (view?.phase !== 'night') return
    keep(withReplan(changes, view, at, hit))
    resting = true
  }

  function undo() {
    tick()
    if (view) keep(withoutLast(changes, view))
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

{#if !site || !mask || !hasScope || !filters.length}
  <NeedsSetup
    hasSite={!!site}
    hasTrees={!!mask}
    {hasScope}
    hasFilter={filters.length > 0}
    to="see what is next"
  />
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
    {site}
    {filters}
    tz={site.tz}
    minAltDeg={rig.minAltDeg}
    onpick={pick}
    onundo={undo}
    {hit}
    {resting}
    onhit={hitTrees}
    onunhit={unhitTrees}
    {replan}
    canReplan={canReplan(rigPlan?.blocks ?? [], view)}
    onreplan={replanNow}
    oncopy={showTonight}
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
