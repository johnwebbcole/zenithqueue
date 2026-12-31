import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import { nextUp } from '../core/nextUp.js'
import { nightOf } from '../core/sky.js'
import { planForRig } from '../core/tonightPlan.js'
import { FILTERS, RIGS } from '../data/gear.js'
import { targets } from '../previews.svelte.js'
import TonightPlans from './TonightPlans.svelte'

const huntsville = { name: 'Huntsville', lat: 34.7304, lon: -86.5861, elevM: 190, tz: 'America/Chicago' }

/** The text on screen, with runs of white space closed up. */
const text = (
  /** @type {Partial<{ site: typeof huntsville, alt: number, date: string, rigId: string, more: object }>} */ options = {},
) => {
  const { site = huntsville, alt = 0, date = '2027-01-08', rigId = null, more = {} } = options
  const choice = { rigId, seeing: /** @type {const} */ ('average') }
  const props = { site, trees: [{ az: 0, alt }], rigs: RIGS, filters: FILTERS, date, choice, onchoose: () => {}, subSec: 300, onsubsec: () => {}, ...more }
  return render(TonightPlans, { props }).body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
}

test('names the date when it isn’t tonight', () => {
  const body = text({ more: { now: new Date('2026-12-28T20:00:00-06:00') } })
  expect(body).toContain('on Jan 8, 2027: ')
  expect(body).toContain('Seeing on Jan 8, 2027')
  expect(body).not.toContain('tonight')
})

test('shows every scope with a button, one suggested and why', () => {
  // Until sunrise it is still the night that began the evening before.
  const body = text({ more: { now: new Date('2027-01-09T02:00:00-06:00') } })
  expect(body).toMatch(/tonight: \w+ targets?, /)
  expect(body.match(/Set up /g)).toHaveLength(2)
  expect(body.match(/Suggested/g)).toHaveLength(1)
  expect(body).toContain('Seeing tonight')
  expect(body).toMatch(/\d{1,2}:\d\d [AP]M to \d{1,2}:\d\d [AP]M/)
})

test('shows only the chosen scope, with darkness, the moon and the trees', () => {
  const body = text({ rigId: 'f4' })
  expect(body).toContain('FLT 91')
  expect(body).not.toContain('EdgeHD')
  expect(body).toContain('Change scope')
  expect(body).toContain('Fully dark from')
  expect(body).toContain('The moon')
  expect(body).toContain('Trees in its direction')
  expect(body).toContain('Copy plan')
})

test('says when there is no darkness, or nothing to plan', () => {
  expect(text({ site: { ...huntsville, lat: 60 }, date: '2027-06-21' })).toContain('never gets fully dark')
  expect(text({ alt: 89 })).toContain('nothing to plan for any scope')
  expect(text({ alt: 89, rigId: 'f4' })).toContain('Nothing to plan with this scope')
  expect(text({ date: '' })).toContain('Choose a date')
})

test('says when targets too small for the scope are the reason there is no plan', () => {
  const [f10, f4] = /** @type {[import('../core/gear.js').Rig, import('../core/gear.js').Rig]} */ (RIGS)
  // 5% of this frame is over 4 degrees.
  const widest = { ...f4, focalMm: 10 }
  const why = 'Targets too small for this scope are left out.'
  expect(text({ rigId: 'f4', more: { rigs: [f10, widest] } })).toMatch(/Nothing to plan with this scope: .* moon\. Targets too small/)
  expect(text({ more: { rigs: [f10, widest] } })).toContain(why)
  expect(text({ more: { rigs: [widest] } })).toMatch(/nothing to plan for any scope .* Targets too small for a scope are left out\./)
  // Here the trees are the whole reason.
  expect(text({ alt: 89 })).not.toContain('too small')
  expect(text({ alt: 89, rigId: 'f4' })).not.toContain('too small')
})

test('follows a replan made on Next up, and says so', () => {
  const replanned = new Date('2027-01-08T23:02:00-06:00')
  const body = text({ rigId: 'f4', more: { changes: [{ replanned, current: null }], now: replanned } })
  expect(body).toContain('Replanned at 11:02 PM')
  expect(body).toContain('Its counts run from 11:02 PM')
  expect(text({ rigId: 'f4' })).not.toContain('Replanned')
  // Minutes before dawn, with no target under way.
  const late = new Date('2027-01-09T05:00:00-06:00')
  expect(text({ rigId: 'f4', more: { changes: [{ replanned: late, current: null }] } })).toContain('Nothing fits in the rest')
})

test('says when Next up shows a target chosen by hand that the plan leaves out', () => {
  const now = new Date('2027-01-08T23:00:00-06:00')
  const said = (/** @type {string} */ targetId) =>
    text({ rigId: 'f4', more: { changes: [{ targetId, since: now }], now } }).includes('chosen by hand')
  const night = /** @type {import('../core/sky.js').Night} */ (nightOf('2027-01-08', huntsville))
  const rig = /** @type {import('../core/gear.js').Rig} */ (RIGS.find(({ id }) => id === 'f4'))
  const plan = planForRig(targets(), { site: huntsville, trees: [{ az: 0, alt: 0 }], rig, filters: FILTERS, night })
  const { current, replacements } = nextUp(now, { night, blocks: plan.blocks }, plan.candidates)
  const other = replacements[0]?.targetId ?? ''
  expect(said(other)).toBe(true)
  expect(said(current?.targetId ?? '')).toBe(false)

  // Replanning around it puts it first in the plan here, so there is nothing left to say.
  const name = targets().find(({ id }) => id === other)?.names[0]
  const pick = { targetId: other, since: now }
  const body = text({ rigId: 'f4', more: { changes: [pick, { replanned: now, current: { ...pick, byHand: true } }], now } })
  expect(body).not.toContain('chosen by hand')
  expect(body).toContain(`Pasting brings names and positions only, so set the rest for each line. ${name} from 11:00 PM`)
})

test('counts the frames with the drop it is given, and says where that came from', () => {
  const frames = (/** @type {string} */ body) =>
    [...body.matchAll(/300 s × (\d+) frame/g)].reduce((sum, found) => sum + Number(found[1]), 0)
  const cooled = text({ rigId: 'f4', more: { drop: { dropC: 8, dropNote: 'From the forecast, fetched just now' } } })
  expect(cooled).toContain('From the forecast, fetched just now')
  expect(frames(cooled)).toBeLessThan(frames(text({ rigId: 'f4' })))
})

test('has one key, for the bars that compare scopes and for the chosen scope’s chart', () => {
  const night = { date: '2027-01-08', trees: [{ az: 0, alt: 0 }] }
  const marks = (/** @type {string | null} */ rigId) => {
    const choice = { rigId, seeing: /** @type {const} */ ('average') }
    const props = { site: huntsville, rigs: RIGS, filters: FILTERS, ...night, choice, onchoose: () => {}, subSec: 300, onsubsec: () => {} }
    return [...render(TonightPlans, { props }).body.matchAll(/data-mark="([^"]+)"/g)].map((found) => found[1])
  }
  const compared = marks(null)
  expect(compared.slice(0, 2)).toEqual(['clear', 'planned'])
  expect(compared.filter((mark) => mark === 'clear')).toHaveLength(1)
  expect(compared).not.toContain('floor')
  expect(marks('f4').filter((mark) => mark === 'clear')).toHaveLength(1)
  expect(marks('f4')).toContain('floor')
})
