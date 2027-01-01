import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import CloudForecast from './CloudForecast.svelte'

const now = Date.parse('2027-01-05T21:05:00Z')
/** @type {import('../forecast.svelte.js').Shown} */
const off = { on: false, fetched: null, reachable: true, asking: false, failure: null, seeing: { held: false, asking: false, failure: null }, own: { saved: false, failure: null, say: '', asking: false, used: false }, now, tz: 'America/Chicago' }
/** As under several nights, unless told otherwise. */
const html = (/** @type {Partial<import('../forecast.svelte.js').Shown> & { several?: boolean }} */ shown) =>
  render(CloudForecast, { props: { ...off, several: true, ...shown, onchange: () => {}, onseeing: () => {}, onretry: () => {}, onkey: () => true, onforget: () => {} } }).body
const text = (/** @type {Parameters<typeof html>[0]} */ shown) =>
  html(shown)
    .replace(/<!--.*?-->/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')

test('is off at first, and says what turning it on would send', () => {
  expect(html({})).not.toMatch(/ checked/)
  expect(text({})).toContain(
    'Sends your position, rounded to about 10 km, and nothing else about your site, to two public weather services: Open-Meteo, and Canada’s weather service for seeing. Open-Meteo can keep its logs for up to 90 days.',
  )
  expect(text({})).not.toContain('Fetched')
  for (const several of [true, false]) {
    expect(text({ several })).toContain('Use a cloud and temperature forecast Fills in each night’s temperature drop, and ticks')
  }
})

test('beside a single night’s drop, speaks of that and leaves the age to its note', () => {
  const one = { on: true, several: false }
  const known = text({ ...one, fetched: now })
  expect(known).toContain('The temperature drop is filled in, unless you type one.')
  expect(known).toContain('Weather data by Open-Meteo.com')
  expect(known).not.toContain('Fetched')
  expect(text({ ...one, failure: 'connection' })).toContain('Type the drop yourself, or try again.')
  expect(text({ ...one, reachable: false })).toContain('No forecast reaches this night.')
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

test('says that it brings haze and where the rows appear, off and on, and credits both sources', () => {
  for (const several of [true, false]) {
    expect(text({ several })).toContain(
      'Also fetches haze, and shows cloud and transparency by the hour under each target’s chart, with seeing in North America.',
    )
    const on = text({ on: true, several, fetched: now })
    expect(on).toContain('Cloud and transparency, which is worked out from haze, show by the hour under each target’s chart.')
    expect(on).toContain('Weather data by Open-Meteo.com , with haze from Copernicus (CAMS)')
  }
})

/** Canada's part, as `agreed` leaves it. */
const seeing = (/** @type {boolean | undefined} */ agreed, more = {}) => ({ ...off.seeing, agreed, ...more })
const boxes = (/** @type {string} */ body) => [...body.matchAll(/<input[^>]*type="checkbox"[^>]*>/g)].map(([box]) => / checked/.test(box))

test('on from before Canada’s weather service was named, asks about it and says who gets what', () => {
  const asks = { on: true, fetched: now, seeing: seeing(undefined) }
  expect(text(asks)).toContain('Add seeing by the hour? In North America, it comes from Canada’s weather service.')
  expect(text(asks)).toContain('your position, rounded to about 10 km, and nothing else about your site')
  expect(text(asks)).toMatch(/Add seeing No thanks/)
  expect(boxes(html(asks))).toEqual([true])
})

test('once answered, a box shows the answer and can change it', () => {
  const yes = { on: true, fetched: now, seeing: seeing(true) }
  expect(boxes(html(yes))).toEqual([true, true])
  expect(text(yes)).toContain('Show seeing too')
  const no = { ...yes, seeing: seeing(false) }
  expect(boxes(html(no))).toEqual([true, false])
  expect(text(no)).toContain('Sends your position, rounded to about 10 km, and nothing else about your site, to Canada’s weather service.')
  for (const answered of [yes, no]) expect(text(answered)).not.toContain('No thanks')
})

test('off, it names only Open-Meteo to someone who said no to the seeing, and asks nothing more', () => {
  const refused = { seeing: seeing(false) }
  expect(text(refused)).toContain(
    'Sends your position, rounded to about 10 km, to Open-Meteo, a public weather service. It can keep its logs for up to 90 days.',
  )
  expect(text(refused)).not.toContain('Canada')
  for (const agreed of [undefined, false]) expect(boxes(html({ seeing: seeing(agreed) }))).toEqual([false])
})

test('credits the seeing once some is held, and says when it failed', () => {
  const on = { on: true, fetched: now }
  expect(text({ ...on, seeing: seeing(true) })).not.toContain('Data Source')
  const held = { ...on, seeing: seeing(true, { held: true }) }
  expect(text(held)).toContain('Data Source: Environment and Climate Change Canada')
  expect(html(held)).toContain('href="https://eccc-msc.github.io/open-data/en/licence/"')
  const failed = text({ ...on, seeing: seeing(true, { failure: 'connection' }) })
  expect(failed).toContain('Canada’s weather service couldn’t be reached for the seeing. Check the connection. Try again')
  expect(text({ ...on, seeing: seeing(true, { failure: 'answer' }) })).toContain('sent no usable seeing forecast. Try again')
})

const own = (more = {}) => ({ ...off.own, saved: true, ...more })

test('a key can be entered once the forecast is on, and not before', () => {
  expect(html({})).not.toContain('type="password"')
  expect(html({ on: true })).toContain('type="password"')
})

test('off with a key saved, says that turning it on uses the key, and can still remove it', () => {
  const shown = text({ own: own() })
  expect(shown).toContain('Your Astrospheric key is saved here, so Astrospheric gets that position and the key too.')
  expect(shown).toContain('It isn’t used while the forecast is off. Remove key')
  expect(html({ own: own() })).not.toContain('type="password"')
})

test('a key doesn’t answer for Canada’s weather service, which still asks', () => {
  const asks = text({ on: true, own: own() })
  expect(asks).toContain('Add seeing by the hour?')
  expect(asks).toContain('With your Astrospheric key, it is used only when Astrospheric can’t give the seeing.')
  expect(text({ on: true })).not.toContain('With your Astrospheric key')
})
