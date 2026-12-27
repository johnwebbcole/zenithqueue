import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import { FILTERS, RIGS } from '../data/gear.js'
import NightTimeline from './NightTimeline.svelte'

const at = (/** @type {string} */ time) => new Date(`2027-01-09T${time}:00-06:00`)
const night = { start: at('00:00'), end: at('05:00') }

/** One target planned from midnight. */
const show = (/** @type {string} */ end, flip = '') => {
  const block = { targetId: 'a', filter: 'l-pro', start: at('00:00'), end: at(end), endsBecause: 'trees' }
  const plan = /** @type {import('../core/tonightPlan.js').RigPlan} */ (
    /** @type {unknown} */ ({
      rig: RIGS[0],
      blocks: [flip ? { ...block, flipAt: at(flip) } : block],
      candidates: [{ target: { id: 'a', names: ['Crab Nebula'] }, windows: [], mosaic: false }],
    })
  )
  const { body } = render(NightTimeline, { props: { plan, filters: FILTERS, night, tz: 'America/Chicago' } })
  return { body, text: body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ') }
}

test('a flip is marked on the bar and given in words', () => {
  const { body, text } = show('03:00', '01:30')
  // An hour and a half into five.
  expect(body).toMatch(/class="flip[^"]*" style="left: 30%/)
  expect(text).toContain('Flips at 1:30 AM')
  expect(text).not.toContain('short turn')
})

test('a flip in the middle of a short block is pointed out', () => {
  expect(show('01:40', '00:50').text).toContain('Flips at 12:50 AM, in the middle of a short turn')
})

test('with no flip there is no mark and no words', () => {
  const { body, text } = show('03:00')
  expect(body).not.toContain('class="flip')
  expect(text).not.toContain('Flips')
})
