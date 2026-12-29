/** The ranking with the real target list and brightness: does each scope get targets that suit it? */
import { describe, expect, test } from 'vitest'
import { FILTERS, RIGS } from '../data/gear.js'
import signals from '../data/signals.json' with { type: 'json' }
import { TARGETS } from '../data/targets.js'
import { openHorizon } from './horizon.js'
import { withSignals } from './pack.js'
import { nightOf } from './sky.js'
import { planForRigs } from './tonightPlan.js'

const site = { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' }
const night = nightOf('2027-01-08', site)
if (!night) throw new Error('expected a night')
const plans = planForRigs(withSignals(TARGETS, signals.targets), RIGS, { site, trees: openHorizon(), filters: FILTERS, night })
const rank = (/** @type {string} */ rigId) =>
  plans.find(({ rig }) => rig.id === rigId)?.candidates.map(({ target }) => target.id) ?? []

describe('downtown Chicago on January 8, 2027, with an open horizon', () => {
  // The California, Soul and Heart nebulae are clear too, but rank 28th, 61st and 65th: they are
  // larger than 80% of the frame and faint in OIII, while unrated galaxies and clusters get half marks (Q-1).
  test('the wide scope’s first 20 hold the Rosette and Jellyfish nebulae', () => {
    expect(rank('f4').slice(0, 20)).toEqual(expect.arrayContaining(['ngc2237', 'ic443']))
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
