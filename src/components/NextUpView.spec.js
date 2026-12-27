import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import NextUpView from './NextUpView.svelte'

const at = (/** @type {string} */ time) => new Date(`2027-01-09T${time}:00-06:00`)
const targets = [
  { id: 'a', names: ['Heart Nebula'] },
  { id: 'b', names: ['Leo Triplet'] },
  { id: 'c', names: ['Rosette Nebula'] },
]
const filters = [{ id: 'f', name: 'Dual filter' }]
const turn = (/** @type {string} */ targetId, /** @type {string} */ end, endsBecause = 'trees') => ({
  targetId,
  filter: 'f',
  end: at(end),
  minutesLeft: 139,
  endsBecause: /** @type {import('../core/planner.js').Block['endsBecause']} */ (endsBecause),
})
const block = { targetId: 'b', filter: 'f', start: at('03:00'), end: at('05:00'), endsBecause: /** @type {const} */ ('dawn') }
const empty = { phase: /** @type {const} */ ('night'), current: null, next: null, replacements: [], picked: false }

/** The text on screen, with runs of white space closed up. */
const html = (/** @type {Partial<import('../core/nextUp.js').NextUp>} */ view, /** @type {object} */ more = {}) => {
  const props = {
    view: { ...empty, ...view },
    now: at('01:00'),
    targets,
    filters,
    tz: 'America/Chicago',
    minAltDeg: 30,
    onpick: () => {},
    onundo: () => {},
    hit: null,
    resting: false,
    onhit: () => {},
    onunhit: () => {},
    ...more,
  }
  return render(NextUpView, { props }).body
}
const text = (/** @type {Partial<import('../core/nextUp.js').NextUp>} */ view, /** @type {object} */ more = {}) =>
  html(view, more).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')

test('shows the current target, its time, what ends it and what follows', () => {
  const body = text({ current: { ...turn('a', '02:30'), manual: false }, next: block })
  expect(body).toContain('Heart Nebula')
  expect(body).toContain('2 h 19 min left')
  expect(body).toContain('Behind the trees at 2:30 AM')
  expect(body).toContain('Dual filter')
  expect(body).toContain('Then Leo Triplet at 3:00 AM')
  expect(body).not.toContain('Undo')
  expect(body).not.toContain('ASIAIR')
})

test('says when a flip is due, and nothing when none is', () => {
  const current = { ...turn('a', '02:30'), manual: false }
  expect(text({ current: { ...current, flipAt: at('01:40') } })).toContain('Flips at 1:40 AM')
  expect(text({ current })).not.toContain('Flips')
})

test.each([
  ['low', 'Below 30° at 2:30 AM'],
  ['moon', 'The moon stops it at 2:30 AM'],
  ['dawn', 'Dawn at 2:30 AM'],
  ['better target', 'Switch targets at 2:30 AM'],
])('a turn ending because %s says so', (because, words) => {
  expect(text({ current: { ...turn('a', '02:30', because), manual: false } })).toContain(words)
})

test('says a change by hand leaves the ASIAIR alone, and offers undo', () => {
  const body = text({ current: { ...turn('c', '02:30'), manual: true }, picked: true })
  expect(body).toContain('The ASIAIR still follows its plan')
  expect(body).toContain('Undo')
})

test('shows each replacement with when it hits the trees and its filter', () => {
  const body = text({ replacements: [turn('b', '04:00'), turn('c', '05:00', 'dawn')] })
  expect(body).toContain('Leo Triplet 2 h 19 min clear Trees at 4:00 AM Dual filter')
  expect(body).toContain('Rosette Nebula 2 h 19 min clear Dawn at 5:00 AM Dual filter')
})

test('says when no replacement has time enough', () => {
  expect(text({ current: { ...turn('a', '02:30'), manual: false } })).toContain('No other target has 90 clear minutes left')
})

test('in a gap, before dark, after dawn and with nothing left', () => {
  expect(text({ next: block })).toContain('Nothing planned until 3:00 AM')
  expect(text({ phase: 'before', next: block })).toContain('First target at 3:00 AM Leo Triplet in 2 h 0 min')
  expect(text({ phase: 'before' })).toContain('Nothing is planned tonight')
  expect(text({ phase: 'after' })).toContain('Dawn has come')
  expect(text({})).toContain('Nothing left tonight')
})

/** The opening tag of the button that says Hit the trees. */
const hitButton = (/** @type {string} */ body) => body.match(/<button([^>]*)>Hit the trees/)?.[1]

test('offers Hit the trees only with a current target', () => {
  const current = { ...turn('a', '02:30'), manual: false }
  expect(hitButton(html({ current }))).not.toContain('disabled')
  expect(hitButton(html({ next: block }))).toContain('disabled')
  expect(hitButton(html({ current }, { resting: true }))).toContain('disabled')
})

test('says how high the trees are now, where, and offers undo', () => {
  const body = text({}, { hit: { az: 224.6, alt: 40.7, raised: true } })
  expect(body).toContain('Trees raised to 41° in the southwest')
  expect(body).toContain('Undo')
})

test('says nothing changed, with nothing to undo, when the trees were already higher', () => {
  const body = text({}, { hit: { az: 224.6, alt: 40.7, raised: false } })
  expect(body).toContain('The trees in the southwest were already that high. Nothing changed.')
  expect(body).not.toContain('Undo')
})
