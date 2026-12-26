import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import { RIGS } from '../data/gear.js'
import TonightPlans from './TonightPlans.svelte'

const huntsville = { name: 'Huntsville', lat: 34.7304, lon: -86.5861, elevM: 190, tz: 'America/Chicago' }

/** The text on screen, with runs of white space closed up. */
const text = (
  /** @type {Partial<{ site: typeof huntsville, alt: number, date: string, rigId: string }>} */ options = {},
) => {
  const { site = huntsville, alt = 0, date = '2027-01-08', rigId = null } = options
  const choice = { rigId, seeing: /** @type {const} */ ('average') }
  const props = { site, trees: [{ az: 0, alt }], rigs: RIGS, date, choice, onchoose: () => {}, subSec: 300, onsubsec: () => {} }
  return render(TonightPlans, { props }).body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
}

test('shows every scope with a button, one suggested and why', () => {
  const body = text()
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
  expect(body).toContain('trees in the target’s direction')
  expect(body).toContain('Copy plan')
})

test('says when there is no darkness, or nothing to plan', () => {
  expect(text({ site: { ...huntsville, lat: 60 }, date: '2027-06-21' })).toContain('never gets fully dark')
  expect(text({ alt: 89 })).toContain('nothing to plan for any scope')
  expect(text({ alt: 89, rigId: 'f4' })).toContain('Nothing to plan with this scope')
  expect(text({ date: '' })).toContain('Choose a date')
})
