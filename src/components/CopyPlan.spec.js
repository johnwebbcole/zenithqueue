import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import { FILTERS, RIGS } from '../data/gear.js'
import { TARGETS } from '../data/targets.js'
import CopyPlan from './CopyPlan.svelte'

const rig = /** @type {import('../core/gear.js').Rig} */ (RIGS[0])
const at = (/** @type {string} */ time) => new Date(`2027-01-09T${time}:00Z`)
const block = (/** @type {string} */ targetId, /** @type {string} */ start, /** @type {string} */ end) => ({
  targetId,
  filter: 'l-extreme',
  start: at(start),
  end: at(end),
  endsBecause: /** @type {const} */ ('trees'),
})

/** A listed target, by whether it has an angle of its own. */
const listed = (/** @type {boolean} */ angled) =>
  /** @type {import('../core/target.js').Target} */ (TARGETS.find((t) => (t.angleDeg !== undefined) === angled))

const first = listed(false)
const galaxy = listed(true)

/** The text on screen, with runs of white space closed up. */
const text = (/** @type {import('../core/planner.js').Block[]} */ blocks, dropC = 0, /** @type {object} */ more = {}) => {
  const props = { blocks, targets: TARGETS, rig, filters: FILTERS, tz: 'America/Chicago', subSec: 300, dropC }
  const body = render(CopyPlan, { props: { ...props, onsubsec: () => {}, ondrop: () => {}, ...more } }).body
  return body.replace(/<!--.*?-->/g, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
}

test('has a line for each block, with what paste can’t carry', () => {
  const body = text([block(first.id, '01:00', '05:05'), block(galaxy.id, '05:05', '07:00')])
  expect(body).toContain('Start the ASIAIR plan at 7:00 PM')
  expect(body).toContain(first.names[0])
  expect(body).toContain('Filter: Optolong L-eXtreme')
  expect(body).toContain('300 s × 43 frames')
  expect(body).toContain('Camera angle: not listed')
  expect(body).toContain(`long side at ${galaxy.angleDeg}°`)
  expect(body).not.toContain('Nothing is planned from')
})

test('gives the camera angle saved for a target, or the one that fits its long side', () => {
  const props = { blocks: [block(galaxy.id, '01:00', '05:00')], targets: TARGETS, rig, filters: FILTERS, tz: 'America/Chicago' }
  const said = (/** @type {number | undefined} */ saved) =>
    render(CopyPlan, {
      props: { ...props, subSec: 300, dropC: 0, onsubsec: () => {}, ondrop: () => {}, angleFor: () => saved },
    }).body.replace(/<!--.*?-->/g, '')
  expect(said(40)).toMatch(/Camera angle: 40°, as you set it/)
  expect(said(0)).toMatch(/Camera angle: 0°, as you set it/)
  const fits = (/** @type {number} */ (galaxy.angleDeg) + 90) % 180
  expect(said(undefined)).toContain(`Camera angle: ${Math.round(fits)}°, to fit the long side at ${galaxy.angleDeg}°`)
})

test('offers each target’s coordinates once, however many turns it has', () => {
  const body = text([
    block(first.id, '01:00', '03:00'),
    block(galaxy.id, '03:00', '05:00'),
    block(first.id, '05:00', '07:00'),
  ])
  expect(body.match(/Copy coordinates/g)).toHaveLength(2)
})

test('gives the delay for a line after a gap, in minutes and seconds', () => {
  const body = text([block(first.id, '01:00', '03:00'), block(galaxy.id, '03:40', '06:00')])
  expect(body).toContain('Nothing is planned from 9:00 PM to 9:40 PM')
  expect(body).toContain('delay this one by 40 minutes (2400 seconds)')
})

test('offers a new plan from a gap, in case there is no delay to set', () => {
  const body = text([block(first.id, '01:00', '03:00'), block(galaxy.id, '03:40', '06:00')])
  expect(body).toContain('start a new one for them at 9:40 PM')
  expect(body).toContain('Copy plan from 9:40 PM')
})

test('says nothing of waiting when the blocks meet', () => {
  const body = text([block(first.id, '01:00', '03:00'), block(galaxy.id, '03:00', '06:00')])
  expect(body).not.toContain('delay')
  expect(body).not.toContain('Copy plan from')
})

test('takes refocuses out of the counts when a drop is expected', () => {
  expect(text([block(first.id, '01:00', '05:05')], 4)).toContain('300 s × 42 frames')
})

test('says ZWO has no part in it', () => {
  expect(text([block(first.id, '01:00', '05:00')])).toContain('ZWO didn’t make or endorse')
})

test('after a replan, counts from then, and gives the count for setting up again', () => {
  const body = text([block(first.id, '01:00', '05:05'), block(galaxy.id, '05:05', '07:00')], 0, { from: at('02:40') })
  expect(body).toContain('start this one now. Its counts run from 8:40 PM')
  // 145 minutes at 5.4 a frame, or 135 after setup.
  expect(body).toContain('300 s × 26 frames')
  expect(body).toContain('If it has to be set up now, take 25.')
  expect(body.match(/set up now/g)).toHaveLength(1)
})

test('a replan that waits for its first target gives the time to start', () => {
  expect(text([block(first.id, '03:00', '05:05')], 0, { from: at('02:40') })).toContain('Start the ASIAIR plan at 9:00 PM')
})

test('uses measured times, and says so', () => {
  const body = text([block(first.id, '01:00', '05:05')], 4, { allowances: { setupMin: 15, gapSec: 15, refocusMin: 5 } })
  // 245 minutes less 15 and two refocuses of 5, at 315 seconds a frame.
  expect(body).toContain('300 s × 41 frames')
  expect(body).toContain('15 minutes of setup for each turn, 15 seconds after each frame for dithering')
  expect(body).toContain('5-minute refocus')
})
