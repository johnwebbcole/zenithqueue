import { beforeEach, expect, it, vi } from 'vitest'
import { CloudForecast } from './forecast.svelte.js'
import { BadAnswer } from './platform/forecast.js'

const HOUR = 3_600_000
const MINUTE = 60_000
const start = Date.parse('2027-01-05T18:00Z')
const chicago = { lat: 41.9, lon: -87.6 }
const elsewhere = { lat: 48.9, lon: 2.4 }
const made = (cloud = 10) => ({ hourly: { time: [start / 1000], cloud_cover: [cloud], temperature_2m: [5] } })

/** @type {Record<string, string>} */
let items
let now = start
const get = vi.fn(async (/** @type {string} */ _address, /** @type {AbortSignal} */ _signal) => /** @type {unknown} */ (made()))
const store = {
  getItem: (/** @type {string} */ key) => items[key] ?? null,
  setItem: (/** @type {string} */ key, /** @type {string} */ value) => void (items[key] = value),
  removeItem: (/** @type {string} */ key) => void delete items[key],
}
const open = () => new CloudForecast({ store, get, now: () => now })

beforeEach(() => {
  items = {}
  now = start
  get.mockReset().mockImplementation(async () => made())
})

it('with the choice off it asks for nothing, and deletes what was saved', async () => {
  await open().ask(chicago)
  expect(Object.keys(items)).toHaveLength(1)
  get.mockClear()
  const forecast = open()
  expect(forecast.saved?.cloud).toEqual([10])
  forecast.keepFor(null)
  await forecast.ask(null)
  await forecast.ask(null, true)
  expect(get).not.toHaveBeenCalled()
  expect(forecast.saved).toBeNull()
  expect(items).toEqual({})
})

it('asks once an hour, also after a reload', async () => {
  await open().ask(chicago)
  now += HOUR - 1
  const later = open()
  await later.ask(chicago)
  expect(get).toHaveBeenCalledTimes(1)
  now += 1
  await later.ask(chicago)
  expect(get).toHaveBeenCalledTimes(2)
  expect(later.saved?.fetched).toBe(now)
})

it('asks at once when the one saved has no temperatures, and keeps its cloud until the answer comes', async () => {
  const old = JSON.stringify({ ...chicago, fetched: start, first: start, cloud: [40] })
  items['zenithqueue.forecast'] = old
  get.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  const forecast = open()
  await forecast.ask(chicago)
  expect(get).toHaveBeenCalledTimes(1)
  expect(forecast.saved?.cloud).toEqual([40])
  // After a failure it waits, as for any other.
  await forecast.ask(chicago)
  expect(get).toHaveBeenCalledTimes(1)
  now += 5 * MINUTE
  await forecast.ask(chicago)
  expect(forecast.saved?.temperature?.at(-1)).toBe(5)
})

it('an answer without usable temperatures is still good for an hour, also after a reload', async () => {
  get.mockResolvedValue({ hourly: { time: [start / 1000], cloud_cover: [10] } })
  await open().ask(chicago)
  await open().ask(chicago)
  expect(get).toHaveBeenCalledTimes(1)
})

it('asks again when the device’s clock was wrong before', async () => {
  await open().ask(chicago)
  now -= 48 * HOUR
  await open().ask(chicago)
  expect(get).toHaveBeenCalledTimes(2)
})

it('asks once while an answer is on its way', async () => {
  const forecast = open()
  const both = [forecast.ask(chicago), forecast.ask(chicago), forecast.ask(chicago, true)]
  expect(forecast.asking).toBe(true)
  await Promise.all(both)
  expect(forecast.asking).toBe(false)
  expect(get).toHaveBeenCalledTimes(1)
})

it.each([
  ['connection', new TypeError('Failed to fetch')],
  ['answer', new BadAnswer('429')],
])('a failure (%s) keeps the last forecast, and waits before asking by itself', async (why, error) => {
  const forecast = open()
  await forecast.ask(chicago)
  now += 2 * HOUR
  get.mockRejectedValue(error)
  await forecast.ask(chicago)
  expect(forecast.failure).toBe(why)
  expect(forecast.saved?.fetched).toBe(start)
  now += MINUTE
  await forecast.ask(chicago)
  expect(get).toHaveBeenCalledTimes(2)
  get.mockResolvedValue(made(80))
  await forecast.ask(chicago, true)
  expect(forecast.failure).toBeNull()
  expect(forecast.saved?.cloud.at(-1)).toBe(80)
})

it('tries by itself again a few minutes after a failure', async () => {
  get.mockRejectedValue(new TypeError('Failed to fetch'))
  const forecast = open()
  await forecast.ask(chicago)
  now += 5 * MINUTE
  await forecast.ask(chicago)
  expect(get).toHaveBeenCalledTimes(2)
})

it('an answer of the wrong shape is a bad answer', async () => {
  get.mockResolvedValue({ hourly: {} })
  const forecast = open()
  await forecast.ask(chicago)
  expect(forecast.failure).toBe('answer')
  expect(items).toEqual({})
})

it('a changed site drops the forecast', async () => {
  const forecast = open()
  await forecast.ask(chicago)
  forecast.keepFor(chicago)
  expect(forecast.saved).not.toBeNull()
  forecast.keepFor(elsewhere)
  expect(forecast.saved).toBeNull()
  expect(items).toEqual({})
  await forecast.ask(elsewhere)
  expect(get.mock.calls.at(-1)?.[0]).toContain('latitude=48.9&longitude=2.4&')
})

it.each([
  ['turned off', null],
  ['the site changed', elsewhere],
])('an answer that arrives after it was %s is thrown away', async (_, place) => {
  /** @type {(answer: unknown) => void} */
  let arrive = () => {}
  get.mockImplementation(() => new Promise((resolve) => (arrive = resolve)))
  const forecast = open()
  const asked = forecast.ask(chicago)
  forecast.keepFor(place)
  expect(get.mock.calls[0]?.[1].aborted).toBe(true)
  expect(forecast.asking).toBe(false)
  arrive(made())
  await asked
  expect(forecast.saved).toBeNull()
  expect(forecast.failure).toBeNull()
  expect(items).toEqual({})
})
