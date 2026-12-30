/** The ranking with the real target list and brightness: does each scope get targets that suit it? */
import { describe, expect, test } from 'vitest'
import { FILTERS, RIGS } from '../data/gear.js'
import signals from '../data/signals.json' with { type: 'json' }
import { TARGETS } from '../data/targets.js'
import { openHorizon } from './horizon.js'
import { totalNights } from './nights.js'
import { withSignals } from './pack.js'
import { nightOf } from './sky.js'
import { clearTargets } from './tonight.js'
import { planForRigs } from './tonightPlan.js'

const site = { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' }
const night = nightOf('2027-01-08', site)
if (!night) throw new Error('expected a night')
const plans = planForRigs(withSignals(TARGETS, signals.targets), RIGS, { site, trees: openHorizon(), filters: FILTERS, night })
const rank = (/** @type {string} */ rigId) =>
  plans.find(({ rig }) => rig.id === rigId)?.candidates.map(({ target }) => target.id) ?? []

describe('downtown Chicago on January 8, 2027, with an open horizon', () => {
  // The California, Soul and Heart nebulae are clear too. All are faint in OIII, and unrated galaxies and
  // clusters get half marks (Q-1), so keeping their framing points lifts
  // all three, but only the California into the first 20.
  test('the wide scope’s first 20 hold the Rosette and Jellyfish nebulae', () => {
    expect(rank('f4').slice(0, 20)).toEqual(expect.arrayContaining(['ngc2237', 'ic443']))
  })
  test('on the wide scope the largest nebulae keep their framing points and rank higher (D-43)', () => {
    // 28th, 60th and 66th when they lost points above 80% of the short side.
    for (const [id, before] of /** @type {const} */ ([['ngc1499', 28], ['ic1848', 60], ['ic1805', 66]])) {
      expect(rank('f4'), id).toContain(id)
      expect(rank('f4').indexOf(id) + 1, id).toBeLessThan(before)
    }
  })
  test('the wide scope’s first 20 all fill close to a quarter of its frame or more', () => {
    const size = new Map(TARGETS.map(({ id, sizeArcmin }) => [id, sizeArcmin[0]]))
    for (const id of rank('f4').slice(0, 20)) expect(size.get(id), id).toBeGreaterThanOrEqual(30)
  })
  test('NGC 1491, 9 arcminutes across, isn’t in the wide scope’s first 10', () => {
    expect(rank('f4')).toContain('ngc1491')
    expect(rank('f4').slice(0, 10)).not.toContain('ngc1491')
  })
  test('the two scopes’ plans open on different targets', () => {
    const [one, two] = plans.map(({ blocks }) => blocks[0]?.targetId)
    expect(one).toBeDefined()
    expect(two).toBeDefined()
    expect(one).not.toBe(two)
  })
})

describe('the wide scope’s plan from downtown Chicago, with an open horizon (D-47)', () => {
  const planOn = (/** @type {string} */ date) => {
    const dark = nightOf(date, site)
    if (!dark) throw new Error('expected a night')
    const options = { site, trees: openHorizon(), filters: FILTERS, night: dark }
    const plan = planForRigs(withSignals(TARGETS, signals.targets), RIGS, options).find(({ rig }) => rig.id === 'f4')
    return { shot: plan?.blocks.map(({ targetId }) => targetId), clear: plan?.candidates.map(({ target }) => target.id) }
  }
  test('December 30, 2026 ends on Jones-Emberson 1 and not on M97, which is still listed', () => {
    const { shot, clear } = planOn('2026-12-30')
    expect(shot?.at(-1)).toBe('jner1')
    expect(shot).not.toContain('m97')
    expect(clear).toContain('m97')
  })
  test('April 8, 2027 opens on Jones-Emberson 1 and not on M97', () => {
    const { shot } = planOn('2027-04-08')
    expect(shot?.[0]).toBe('jner1')
    expect(shot).not.toContain('m97')
  })
  test('January 8, 2027, with nothing too small in it, is as it was', () => {
    expect(planOn('2027-01-08').shot).toEqual(['ngc2174', 'ngc4631'])
  })
})

/** The made-up tree line of the recordings, `exampleHzn` in e2e/docs/support.js. */
const trees = Array.from({ length: 360 }, (_, az) => {
  const wave = (/** @type {number} */ from, /** @type {number} */ turns) => Math.sin((from * turns * Math.PI) / 180)
  return { az, alt: Math.max(0, 24 + 12 * wave(az + 200, 1) + 5 * wave(az, 5) + 3 * wave(az, 17)) }
})

describe('downtown Chicago over January 5, 6, 8 and 9, 2027, behind a made-up tree line', () => {
  const targets = withSignals(TARGETS, signals.targets)
  const nights = ['2027-01-05', '2027-01-06', '2027-01-08', '2027-01-09'].map((date) => {
    const night = nightOf(date, site)
    if (!night) throw new Error('expected a night')
    return { date, night }
  })
  const [narrow, wide] = RIGS.map((rig) =>
    totalNights(
      targets,
      nights.map(({ date, night }) => {
        const rows = clearTargets(targets, { site, trees, rig, filters: FILTERS, night })
        return { date, ticked: true, found: { night, rows } }
      }),
    ).map(({ target }) => target),
  )

  test('the wide scope’s first ten hold the Jellyfish and Monkey Head nebulae, and few tiny targets (D-45)', () => {
    const first = wide?.slice(0, 10) ?? []
    expect(first.map(({ id }) => id)).toEqual(expect.arrayContaining(['ic443', 'ngc2174']))
    expect(first.filter(({ sizeArcmin }) => sizeArcmin[0] < 10).length).toBeLessThanOrEqual(3)
  })
  test('the two scopes open on different targets', () => {
    expect(wide?.[0]?.id).toBeDefined()
    expect(narrow?.[0]?.id).not.toBe(wide?.[0]?.id)
  })
})
