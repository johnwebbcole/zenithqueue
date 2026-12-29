import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import SeveralNights from './SeveralNights.svelte'

const chicago = { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' }
const html = (/** @type {import('../core/nights.js').Evening[]} */ evenings, site = chicago) =>
  render(SeveralNights, { props: { evenings, site, onlast: () => {}, ontick: () => {} } }).body.replace(/<!--.*?-->/g, '')
const text = (/** @type {string} */ body) => body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')

test('has a box for each night with its day, ticked or not, and the last night to change', () => {
  const body = html([
    { date: '2027-01-05', ticked: true },
    { date: '2027-01-06', ticked: false },
    { date: '2027-01-07', ticked: true },
  ])
  expect(text(body)).toContain('Tue Jan 5 Wed Jan 6 Thu Jan 7')
  expect(body.match(/type="checkbox"( checked)?/g)).toEqual(['type="checkbox" checked', 'type="checkbox"', 'type="checkbox" checked'])
  expect(body).toMatch(/type="date" value="2027-01-07" min="2027-01-06" max="2027-01-18"/)
  expect(text(body)).not.toContain('Not dark')
})

test('shows the cloud of each night, and which are past the forecast', () => {
  const body = html([
    { date: '2027-01-05', ticked: true, cloud: 0 },
    { date: '2027-01-06', ticked: false, cloud: 85 },
    { date: '2027-01-07', ticked: true, cloud: null },
    { date: '2027-01-08', ticked: true },
  ])
  expect(text(body)).toContain('Tue Jan 5 0% cloud Wed Jan 6 85% cloud Thu Jan 7 No forecast Fri Jan 8 ')
  expect(text(body).match(/orecast|cloud/g)).toHaveLength(3)
})

test('says which nights never get dark', () => {
  const body = html(
    [
      { date: '2027-06-21', ticked: true },
      { date: '2027-06-22', ticked: true },
    ],
    { ...chicago, lat: 60 },
  )
  expect(text(body).match(/Not dark/g)).toHaveLength(2)
})
