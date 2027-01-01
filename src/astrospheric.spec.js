import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AstrosphericForecast } from './astrospheric.svelte.js'

const HOUR = 3_600_000
const start = Date.parse('2027-01-05T18:20Z')
const first = Date.parse('2027-01-05T18:00Z')
const chicago = { lat: 41.9, lon: -87.6 }
const elsewhere = { lat: 47.6, lon: -122.3 }
/** Made up, and plainly so. */
const KEY = 'MADE-UP-KEY-not-real'
/** Dark for 12 hours, from midnight in Greenwich on the 6th, or so many days later. */
const dark = (day = 0) => {
  const from = Date.parse('2027-01-06T00:00Z') + day * 24 * HOUR
  return { start: new Date(from), end: new Date(from + 11 * HOUR) }
}
const night = dark()

/** @type {Record<string, string>} */
let items
let now = start
/** 82 hours from the present one, as it really answers. */
const answer = (seeing = 3) => {
  const from = Math.floor(now / HOUR) * HOUR
  const cell = (/** @type {number} */ ActualValue) => ({ ValueColor: '#123456', ActualValue })
  return {
    APICreditsRemaining: 96500,
    HourlyForecast: Array.from({ length: 82 }, (_, i) => ({
      UTCForecastHour: new Date(from + i * HOUR).toISOString(),
      HourOffset: i,
      ...{ Cloud: cell(20.25), Transparency: cell(8), Seeing: cell(seeing) },
    })),
  }
}
const good = async () => ({ status: 200, body: /** @type {unknown} */ (answer()) })
const post = vi.fn(async (/** @type {string} */ _address, /** @type {any} */ _body, /** @type {AbortSignal} */ _signal) => good())
const store = {
  getItem: (/** @type {string} */ key) => items[key] ?? null,
  setItem: (/** @type {string} */ key, /** @type {string} */ value) => void (items[key] = value),
  removeItem: (/** @type {string} */ key) => void delete items[key],
}
const open = () => new AstrosphericForecast({ store, post, now: () => now })
const keyed = () => {
  const own = open()
  own.setKey(KEY)
  return own
}
const held = (/** @type {AstrosphericForecast} */ own) => Object.keys(own.saved?.hours ?? {}).length

/** @type {import('vitest').MockInstance[]} */
let logs = []
beforeEach(() => {
  items = {}
  now = start
  post.mockReset().mockImplementation(good)
  logs = /** @type {const} */ (['log', 'info', 'warn', 'error', 'debug']).map((name) => vi.spyOn(console, name))
})
afterEach(() => {
  for (const log of logs) expect(log).not.toHaveBeenCalled()
  vi.restoreAllMocks()
  // Wherever a test left things, the key is in its own place or nowhere.
  const { 'zenithqueue.astrospheric-key': _, ...others } = items
  expect(JSON.stringify(others)).not.toContain(KEY)
})

it('with no key, asks for nothing', async () => {
  const own = open()
  expect(own.hasKey).toBe(false)
  await own.ask(chicago, night, true)
  expect(post).not.toHaveBeenCalled()
})

it('with the forecast off, no site or no chart, asks for nothing, and keeps the key', async () => {
  const own = keyed()
  await own.ask(null, night, true)
  await own.ask(chicago, null, true)
  expect(post).not.toHaveBeenCalled()
  expect(own.hasKey).toBe(true)
})

it('asks once, with the key in the body alone', async () => {
  const own = keyed()
  const going = own.ask({ lat: 41.8781, lon: -87.6298 }, night)
  expect(own.asking).toBe(true)
  await going
  expect(post).toHaveBeenCalledTimes(1)
  const [address, body] = post.mock.calls[0] ?? []
  expect(address).toBe('https://v2-api-public.astrospheric.com/api/GetForecastData')
  expect(body).toEqual({ APIKey: KEY, Latitude: 41.9, Longitude: -87.6, Variables: ['Cloud', 'Transparency', 'Seeing'] })
  expect(own.asking).toBe(false)
  expect(own.failure).toBeNull()
  expect(held(own)).toBe(82)
  expect(own.saved).toMatchObject({ ...chicago, credits: 96500, fetched: start })
})

it('nothing it shows or holds has the key', async () => {
  const own = keyed()
  await own.ask(chicago, night)
  expect(JSON.stringify([own.saved, own.failure, own.say, own.hasKey, { ...own }])).not.toContain(KEY)
})

it('asks again only after an hour, for any night, also after a reload', async () => {
  const own = keyed()
  await own.ask(chicago, night)
  await own.ask(chicago, dark(1))
  now += HOUR - 1
  await own.ask(chicago, night, true)
  await open().ask(chicago, night)
  expect(post).toHaveBeenCalledTimes(1)
  now += 1
  await own.ask(chicago, night)
  expect(post).toHaveBeenCalledTimes(2)
})

it('another open tab’s answer counts toward the hour, and is used', async () => {
  const [one, two] = [keyed(), open()]
  await one.ask(chicago, night)
  await two.ask(chicago, night)
  expect(post).toHaveBeenCalledTimes(1)
  expect(held(two)).toBe(82)
})

it('asks for no night out of reach, or over', async () => {
  const own = keyed()
  for (const day of [3, 8, -1]) await own.ask(chicago, dark(day))
  expect(post).not.toHaveBeenCalled()
})

it('nights switched while it is on its way share the one answer', async () => {
  const own = keyed()
  const going = own.ask(chicago, night)
  await own.ask(chicago, dark(1))
  await going
  expect(post).toHaveBeenCalledTimes(1)
})

it('a night already begun keeps its earlier hours', async () => {
  const own = keyed()
  await own.ask(chicago, night)
  now = +night.start + 5 * HOUR
  post.mockImplementation(async () => ({ status: 200, body: answer(5) }))
  await own.ask(chicago, night)
  expect(own.saved?.hours[+night.start]?.[2]).toBe(3)
  expect(own.saved?.hours[+night.start + 5 * HOUR]?.[2]).toBe(5)
})

describe('a key it doesn’t accept', () => {
  const refuse = async () => ({ status: 403, body: { ErrorInfo: `Invalid API key ${KEY}` } })
  it('says so, keeps it, and stops asking until it is changed', async () => {
    post.mockImplementation(refuse)
    const own = keyed()
    await own.ask(chicago, night)
    expect(own.failure).toBe('refused')
    expect(own.say).toBe('')
    expect(own.hasKey).toBe(true)
    now += 30 * 24 * HOUR
    const later = { start: new Date(now), end: new Date(now + HOUR) }
    await own.ask(chicago, later, true)
    const again = open()
    expect(again.failure).toBe('refused')
    await again.ask(elsewhere, later, true)
    expect(post).toHaveBeenCalledTimes(1)
  })
  it('a new one is tried at once', async () => {
    post.mockImplementation(refuse)
    const own = keyed()
    await own.ask(chicago, night)
    post.mockImplementation(good)
    expect(own.setKey('  ANOTHER-made-up-key\n')).toBe(true)
    expect(own.failure).toBeNull()
    await own.ask(chicago, night)
    expect(post.mock.lastCall?.[1].APIKey).toBe('ANOTHER-made-up-key')
    expect(held(own)).toBe(82)
  })
})

it.each([
  ['credits', 403, { ErrorInfo: 'Monthly credit cap exceeded' }],
  ['busy', 429, 'Too many requests'],
  ['answer', 200, { HourlyForecast: [] }],
  ['answer', 400, { ErrorInfo: 'Malformed' }],
])('a failure (%s, %i) keeps what was held and waits an hour, also after a reload', async (failure, status, body) => {
  const own = keyed()
  await own.ask(chicago, night)
  now += HOUR
  post.mockImplementation(async () => ({ status, body }))
  await own.ask(chicago, night)
  expect(own.failure).toBe(failure)
  expect(held(own)).toBe(82)
  now += HOUR - 1
  await own.ask(chicago, night)
  const again = open()
  expect(again.failure).toBe(failure)
  await again.ask(chicago, night)
  expect(post).toHaveBeenCalledTimes(2)
  now += 1
  post.mockImplementation(good)
  await own.ask(chicago, night)
  expect(own.failure).toBeNull()
})

it('with no connection, the person or a connection that comes back can ask at once', async () => {
  post.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  const own = keyed()
  await own.ask(chicago, night)
  expect(own.failure).toBe('connection')
  await own.ask(chicago, night)
  expect(post).toHaveBeenCalledTimes(1)
  await own.ask(chicago, night, true)
  expect(own.failure).toBeNull()
})

it('outside its area, it is left alone for a day, unless the site moves', async () => {
  post.mockImplementation(async () => ({ status: 200, body: 'No Data' }))
  const own = keyed()
  await own.ask(chicago, night)
  expect(own.failure).toBe('outside')
  now += 23 * HOUR
  await own.ask(chicago, dark(1), true)
  expect(post).toHaveBeenCalledTimes(1)
  await own.ask(elsewhere, dark(1))
  expect(post).toHaveBeenCalledTimes(2)
})

it('removing the key deletes it and what it fetched, and an answer on its way is thrown away', async () => {
  const own = keyed()
  await own.ask(chicago, night)
  now += HOUR
  let arrive = () => {}
  post.mockImplementation(() => new Promise((resolve) => (arrive = () => resolve({ status: 200, body: answer() }))))
  const going = own.ask(chicago, night)
  own.forget()
  expect(post.mock.lastCall?.[2].aborted).toBe(true)
  expect(own.asking).toBe(false)
  arrive()
  await going
  expect(own.hasKey).toBe(false)
  expect(own.saved).toBeNull()
  expect(items).toEqual({})
  await own.ask(chicago, night, true)
  expect(post).toHaveBeenCalledTimes(2)
})

it('a key removed in another tab is gone from this one, even with an answer on its way', async () => {
  const [one, two] = [keyed(), open()]
  let arrive = () => {}
  post.mockImplementation(() => new Promise((resolve) => (arrive = () => resolve({ status: 200, body: answer() }))))
  const going = two.ask(chicago, night)
  one.forget()
  arrive()
  await going
  expect(items).toEqual({})
  await two.ask(chicago, night)
  expect(two.hasKey).toBe(false)
  expect(two.saved).toBeNull()
  expect(post).toHaveBeenCalledTimes(1)
})

it.each([
  ['turned off', null],
  ['moved', elsewhere],
])('with the forecast %s, what it fetched goes and the key stays', async (_, place) => {
  const own = keyed()
  await own.ask(chicago, night)
  own.keepFor(chicago)
  expect(held(own)).toBe(82)
  own.keepFor(place)
  expect(own.saved).toBeNull()
  expect(Object.keys(items)).toEqual(['zenithqueue.astrospheric-key'])
  expect(own.hasKey).toBe(true)
})

it('an empty key isn’t saved, and neither is one the browser refuses to keep', () => {
  const own = open()
  expect(own.setKey('   ')).toBe(false)
  expect(items).toEqual({})
  const full = { ...store, setItem: () => { throw new Error('full') } }
  const other = new AstrosphericForecast({ store: full, post, now: () => now })
  expect(other.setKey(KEY)).toBe(false)
  expect(other.hasKey).toBe(false)
})

it('hours come back by the hour, in order of time', async () => {
  const own = keyed()
  await own.ask(chicago, night)
  expect(own.saved?.hours[first]).toEqual([20, 8, 3])
})
