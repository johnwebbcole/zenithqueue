import { beforeEach, expect, it, vi } from 'vitest'
import { BadAnswer } from './platform/forecast.js'
import { SeeingForecast } from './seeing.svelte.js'

const HOUR = 3_600_000
const MINUTE = 60_000
const start = Date.parse('2027-01-05T18:00Z')
const run = start - 6 * HOUR
const chicago = { lat: 41.9, lon: -87.6 }
const elsewhere = { lat: 45.5, lon: -73.6 }
/** Dark for these many hours, from midnight in Greenwich on the 6th. */
const dark = (/** @type {number} */ hours, day = 0) => {
  const from = Date.parse('2027-01-06T00:00Z') + day * 24 * HOUR
  return { start: new Date(from), end: new Date(from + (hours - 1) * HOUR) }
}
const night = dark(8)

/** @type {Record<string, string>} */
let items
let now = start
const hourOf = (/** @type {string} */ address) => String(new URL(address).searchParams.get('time'))
const made = (/** @type {string} */ address, value = 3) => ({
  features: [{ properties: { value, time: hourOf(address), dim_reference_time: new Date(run).toISOString() } }],
})
const get = vi.fn(async (/** @type {string} */ address, /** @type {AbortSignal} */ _signal) => /** @type {unknown} */ (made(address)))
const store = {
  getItem: (/** @type {string} */ key) => items[key] ?? null,
  setItem: (/** @type {string} */ key, /** @type {string} */ value) => void (items[key] = value),
  removeItem: (/** @type {string} */ key) => void delete items[key],
}
const open = () => new SeeingForecast({ store, get, now: () => now })
const held = (/** @type {SeeingForecast} */ seeing) => Object.keys(seeing.saved?.hours ?? {}).length
const asked = () => get.mock.calls.map(([address]) => Number(hourOf(address).slice(11, 13)))

beforeEach(() => {
  items = {}
  now = start
  get.mockReset().mockImplementation(async (address) => made(address))
})

it('not agreed to, it asks for nothing, and deletes what was saved', async () => {
  await open().ask(chicago, night)
  expect(Object.keys(items)).toEqual(['zenithqueue.seeing'])
  get.mockClear()
  const seeing = open()
  expect(held(seeing)).toBe(8)
  await seeing.ask(null, night, true)
  expect(get).not.toHaveBeenCalled()
  expect(seeing.saved).toBeNull()
  expect(items).toEqual({})
})

it('asks for each dark hour of the night shown once, the first by itself and then no more than three at a time', async () => {
  let going = 0
  /** @type {number[]} */
  const together = []
  get.mockImplementation(async (address) => {
    together.push(++going)
    await new Promise((resolve) => setTimeout(resolve))
    going--
    return made(address)
  })
  const seeing = open()
  const all = seeing.ask({ lat: 41.8781, lon: -87.6298 }, night)
  expect(seeing.asking).toBe(true)
  expect(get).toHaveBeenCalledTimes(1)
  await all
  expect(asked().toSorted()).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
  expect(together.slice(0, 2)).toEqual([1, 1])
  expect(Math.max(...together)).toBe(3)
  expect(get.mock.calls.every(([address]) => address.includes('bbox=41.8,-87.7,42.0,-87.5&'))).toBe(true)
  expect(seeing.asking).toBe(false)
  expect(seeing.failure).toBeNull()
})

it('asks nothing again within 6 hours, also after a reload', async () => {
  const later = dark(8, 1)
  await open().ask(chicago, later)
  now += 6 * HOUR - 1
  const seeing = open()
  await seeing.ask(chicago, later)
  expect(get).toHaveBeenCalledTimes(8)
  now += 1
  await seeing.ask(chicago, later)
  expect(get).toHaveBeenCalledTimes(16)
})

it('asks for nothing out of reach', async () => {
  await open().ask(chicago, dark(8, 4))
  await open().ask(chicago, null)
  expect(get).not.toHaveBeenCalled()
})

it('stops at the first answer from outside the area, and leaves it alone for 6 hours', async () => {
  get.mockResolvedValue({})
  const seeing = open()
  await seeing.ask(chicago, night)
  await seeing.ask(chicago, dark(8, 1), true)
  await open().ask(chicago, night)
  expect(get).toHaveBeenCalledTimes(1)
  expect(seeing.saved?.outside).toBe(start)
  expect(seeing.failure).toBeNull()
  now += 6 * HOUR
  await seeing.ask(chicago, dark(8, 1))
  expect(get).toHaveBeenCalledTimes(2)
})

it.each([
  ['connection', () => Promise.reject(new TypeError('Failed to fetch'))],
  ['answer', () => Promise.reject(new BadAnswer('Not JSON'))],
  ['answer', async () => ({ features: [{ properties: { value: 6 } }] })],
])('stops at the first failure (%s), and waits before asking by itself', async (why, fail) => {
  get.mockImplementation(fail)
  const seeing = open()
  await seeing.ask(chicago, night)
  expect(seeing.failure).toBe(why)
  expect(items).toEqual({})
  now += 5 * MINUTE - 1
  await seeing.ask(chicago, night)
  // Nor for another night.
  await seeing.ask(chicago, dark(8, 1))
  expect(get).toHaveBeenCalledTimes(1)
  now += 1
  get.mockImplementation(async (address) => made(address))
  await seeing.ask(chicago, night)
  expect(seeing.failure).toBeNull()
  expect(held(seeing)).toBe(8)
})

it('a failure part way keeps the hours that came, stops the rest, and asks only for those missing next', async () => {
  get.mockImplementation(async (address, signal) => {
    const hour = hourOf(address).slice(11, 13)
    if (hour === '00') return made(address)
    // The one after it has asked for another by the time this fails.
    if (hour === '01') return new Promise((resolve) => setTimeout(() => resolve(made(address))))
    if (hour === '03') return new Promise((_, reject) => setTimeout(() => reject(new TypeError('Failed to fetch')), 10))
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
  })
  const seeing = open()
  await seeing.ask(chicago, night)
  expect(asked()).toEqual([0, 1, 2, 3, 4])
  expect(get.mock.calls[2]?.[1].aborted).toBe(true)
  expect(seeing.failure).toBe('connection')
  expect(held(seeing)).toBe(2)
  expect(held(open())).toBe(2)
  get.mockClear().mockImplementation(async (address) => made(address))
  await seeing.ask(chicago, night, true)
  expect(asked().toSorted()).toEqual([2, 3, 4, 5, 6, 7])
})

it('another night picked while one is on its way takes its place, and the same night doesn’t', async () => {
  /** @type {(() => void)[]} */
  const waiting = []
  get.mockImplementation((address) => new Promise((resolve) => waiting.push(() => resolve(made(address)))))
  const seeing = open()
  const first = seeing.ask(chicago, night)
  await seeing.ask(chicago, { ...night })
  expect(get).toHaveBeenCalledTimes(1)
  get.mockImplementation(async (address) => made(address))
  const second = seeing.ask(chicago, dark(3, 1))
  expect(get.mock.calls[0]?.[1].aborted).toBe(true)
  waiting[0]?.()
  await Promise.all([first, second])
  expect(get).toHaveBeenCalledTimes(4)
  expect(held(seeing)).toBe(3)
  expect(seeing.asking).toBe(false)
})

it.each([
  ['refused or turned off', null],
  ['for another site', elsewhere],
])('an answer that arrives after it was %s is thrown away', async (_, place) => {
  let arrive = () => {}
  get.mockImplementation((address) => new Promise((resolve) => (arrive = () => resolve(made(address)))))
  const seeing = open()
  const all = seeing.ask(chicago, night)
  seeing.keepFor(place)
  expect(get.mock.calls[0]?.[1].aborted).toBe(true)
  expect(seeing.asking).toBe(false)
  arrive()
  await all
  expect(get).toHaveBeenCalledTimes(1)
  expect(seeing.saved).toBeNull()
  expect(items).toEqual({})
})

it('a new site drops it', async () => {
  const seeing = open()
  await seeing.ask(chicago, night)
  seeing.keepFor(chicago)
  expect(held(seeing)).toBe(8)
  seeing.keepFor(elsewhere)
  expect(seeing.saved).toBeNull()
  expect(items).toEqual({})
})

it('paused, it stops what is on its way, keeps what came, and can go on later', async () => {
  get.mockImplementation(async (address, signal) => {
    if (hourOf(address).slice(11, 13) === '00') return made(address)
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
  })
  const seeing = open()
  const all = seeing.ask(chicago, night)
  await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(4))
  seeing.pause()
  await all
  expect([seeing.asking, seeing.failure, held(seeing)]).toEqual([false, null, 1])
  get.mockClear().mockImplementation(async (address) => made(address))
  await seeing.ask(chicago, night)
  expect(get).toHaveBeenCalledTimes(7)
})
