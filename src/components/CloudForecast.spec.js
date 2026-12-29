import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import CloudForecast from './CloudForecast.svelte'

const now = Date.parse('2027-01-05T21:05:00Z')
/** @type {import('../forecast.svelte.js').Shown} */
const off = { on: false, fetched: null, reachable: true, asking: false, failure: null, now, tz: 'America/Chicago' }
const html = (/** @type {Partial<import('../forecast.svelte.js').Shown>} */ shown) =>
  render(CloudForecast, { props: { ...off, ...shown, onchange: () => {}, onretry: () => {} } }).body
const text = (/** @type {Parameters<typeof html>[0]} */ shown) =>
  html(shown)
    .replace(/<!--.*?-->/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')

test('is off at first, and says what turning it on would send', () => {
  expect(html({})).not.toMatch(/ checked/)
  expect(text({})).toContain(
    'Sends your position, rounded to about 10 km, to Open-Meteo, a public weather service. It can keep its logs for up to 90 days.',
  )
  expect(text({})).not.toContain('Fetched')
})

test('says when it was fetched, on the site’s clock, and where from', () => {
  const shown = { on: true, fetched: now - 3 * 3_600_000 }
  expect(text(shown)).toContain('Fetched 3 hours ago, on Jan 5 at 12:05 PM. Weather data by Open-Meteo.com')
  expect(html(shown)).toContain('href="https://open-meteo.com/"')
  expect(text(shown)).toContain('Past about five days it is a rough guide')
})

test('a failure says so beside the last forecast, or what to do without one', () => {
  const old = text({ on: true, fetched: now - 7_200_000, failure: 'connection' })
  expect(old).toContain('Fetched 2 hours ago')
  expect(old).toContain('couldn’t be reached. Check the connection. This is the last forecast.')
  expect(old).toContain('Try again')
  expect(text({ on: true, failure: 'answer' })).toContain('no usable forecast. Tick the nights yourself, or try again.')
})

test('says when the nights are too far off to ask about', () => {
  expect(text({ on: true, reachable: false })).toContain('No forecast reaches these nights. It covers the next 16 days.')
})
