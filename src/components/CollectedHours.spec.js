import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import { FILTERS, RIGS } from '../data/gear.js'
import CollectedHours from './CollectedHours.svelte'
import ImportHours from './ImportHours.svelte'
import TargetDetail from './TargetDetail.svelte'
import TargetList from './TargetList.svelte'

const huntsville = { name: 'Huntsville', lat: 34.7304, lon: -86.5861, elevM: 190, tz: 'America/Chicago' }
const rig = /** @type {import('../core/gear.js').Rig} */ (RIGS[0])
const night = { site: huntsville, trees: [{ az: 0, alt: 0 }], rig, filters: FILTERS, date: '2027-01-08' }

const plain = (/** @type {string} */ body) => body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
const hours = (/** @type {Record<string, unknown>} */ props) => plain(render(CollectedHours, { props: { filters: FILTERS, ...props } }).body)

test('shows a target’s hours by filter, their total and what is left of the goal', () => {
  const body = hours({ byFilter: { 'l-extreme': 3, 'l-pro': 1.5, Ha: 0.5 }, imported: true, goal: 12 })
  expect(body).toContain('5 h collected')
  expect(body).toContain('Optolong L-eXtreme: 3 h')
  expect(body).toContain('Optolong L-Pro: 1.5 h')
  expect(body).toContain('Ha: 0.5 h')
  expect(body).toContain('7 h to go')
  // Rounded up, so it and the total rounded down make the goal.
  expect(hours({ byFilter: { 'l-pro': 31 / 6 }, imported: true, goal: 10 })).toContain('4.9 h to go')
})

test('names a header name after your filter, on one line with its other hours', () => {
  const filters = [...FILTERS, { id: 'filter-1', name: 'Baader Ha', passes: [] }]
  const body = hours({ filters, byFilter: { 'filter-1': 1, Ha: 0.5 }, imported: true })
  expect(body).toContain('Baader Ha: 1.5 h')
  expect(body.match(/Ha:/g)).toHaveLength(1)
})

test('says a goal is reached, or that there is none', () => {
  expect(hours({ byFilter: { 'l-pro': 4 }, imported: true, goal: 4 })).toContain('Goal reached')
  expect(hours({ byFilter: { 'l-pro': 4 }, imported: true })).toContain('With no goal, it counts as unfinished')
})

test('tells a target with no hours from a device with nothing imported', () => {
  expect(hours({ imported: true })).toContain('None in the imported file')
  expect(hours({})).toContain('No hours imported')
})

test('shows the hours on the target’s page', () => {
  const props = { ...night, id: 'm76', byFilter: { 'l-extreme': 2 }, imported: true }
  expect(plain(render(TargetDetail, { props }).body)).toContain('2 h collected')
})

test('shows hours and goals on the list, and nothing for a target with neither', () => {
  const progress = { m76: { hours: 2.5, goalHours: 10 }, m31: { hours: 3 }, m97: { hours: 0, goalHours: 5 } }
  const body = plain(render(TargetList, { props: { ...night, progress } }).body)
  expect(body).toContain('Collected: 2.5 of 10 h')
  expect(body).toContain('Collected: 3 h')
  expect(body).toContain('Collected: 0 of 5 h')
  expect(body.match(/Collected:/g)).toHaveLength(3)
  expect(body).toContain('Not shot yet')
})

test('offers no “not shot yet” until there are hours', () => {
  expect(plain(render(TargetList, { props: night }).body)).not.toContain('Not shot yet')
})

test('says when the imported file was made', () => {
  const props = { imported: { made: '2027-01-08T12:00:00.000Z', targets: {}, nights: [] }, onimport: () => {} }
  const body = plain(render(ImportHours, { props }).body)
  expect(body).toContain('Import hours')
  expect(body).toMatch(/Hours from a file made Jan 8, 2027/)
})
