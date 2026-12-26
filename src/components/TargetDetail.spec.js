import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import { RIGS } from '../data/gear.js'
import TargetDetail from './TargetDetail.svelte'
import TargetList from './TargetList.svelte'

const huntsville = { name: 'Huntsville', lat: 34.7304, lon: -86.5861, elevM: 190, tz: 'America/Chicago' }
const rig = /** @type {import('../core/gear.js').Rig} */ (RIGS[0])

const html = (/** @type {Partial<{ id: string, alt: number, date: string }>} */ options = {}) => {
  const { id = 'm76', alt = 0, date = '2027-01-08' } = options
  return render(TargetDetail, { props: { id, site: huntsville, trees: [{ az: 0, alt }], rig, date } }).body
}
const text = (/** @type {Parameters<typeof html>[0]} */ options = {}) =>
  html(options).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')

const times = /\d{1,2}:\d\d [AP]M to \d{1,2}:\d\d [AP]M/g

// M81 is a galaxy, so on January 25 moonrise ends its night.
test.each([
  ['m76', '2027-01-08'],
  ['m81', '2027-01-25'],
])('names each thing drawn and gives the same times as the list: %s on %s', (id, date) => {
  const list = render(TargetList, { props: { site: huntsville, trees: [{ az: 0, alt: 0 }], rig, date } })
  const row = list.body.split(`href="#targets/${id}"`)[1]?.split('</h2>')[1]?.split('href="#targets/')[0] ?? ''
  const listed = row.replace(/<[^>]*>/g, '').match(times)
  expect(listed).toBeTruthy()

  const body = text({ id, date })
  expect(body.match(times)).toEqual(listed)
  for (const label of ['Clear to shoot', 'Trees in its direction', '2° margin above the trees', 'Lowest altitude, 30°']) {
    expect(body).toContain(label)
  }
  // Each time is also written on the chart.
  for (const time of listed?.[0]?.split(' to ') ?? []) expect(body.split(time).length).toBeGreaterThan(2)
})

test('still draws the curve of a target that never clears', () => {
  expect(html({ alt: 89 })).toMatch(/<polyline[^>]*class="curve/)
  expect(text({ alt: 89 })).toContain('It is never clear on that night')
})

test('says so for an unknown id, and links back', () => {
  expect(text({ id: 'nothing' })).toContain('There is no target called “nothing”')
  expect(html({ id: 'nothing' })).toContain('href="#targets"')
})

test('asks for a date when there is none', () => {
  expect(text({ date: '' })).toContain('Choose a date')
})

test('names the filter, and says how much time the moon spoils for it', () => {
  expect(text({ id: 'm81', date: '2027-01-25' })).toMatch(/Filter: Optolong L-Pro .*The moon takes \d+ minutes/)
  expect(text({ id: 'm76' })).toContain('Filter: Optolong L-eXtreme')
  expect(text({ id: 'm76' })).not.toContain('The moon takes')
})

test('blames the moon, not the trees, when it takes the whole night', () => {
  // The night of the full moon.
  const body = text({ id: 'm81', date: '2027-01-22' })
  expect(body).toMatch(/The moon takes \d+ minutes/)
  expect(body).not.toContain('never clear')
})
