import { expect, test, vi } from 'vitest'
import { FILTERS, RIGS } from '../data/gear.js'
import { TARGETS } from '../data/targets.js'
import { NIGHTS_REMEMBERED, NightWork } from './nightWork.js'
import { nightOf } from './sky.js'
import { addDays, clearTargets } from './tonight.js'

const site = { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' }
const [f10, f4] = /** @type {[import('./gear.js').Rig, import('./gear.js').Rig]} */ (RIGS)
const options = { site, trees: [{ az: 0, alt: 20 }], rig: f4, filters: FILTERS }
const targets = TARGETS.slice(0, 40)
const key = NightWork.keyOf(options)
const dates = ['2027-01-05', '2027-01-06']

/** One whose clock moves on 5 ms at every look, so that it pauses often. */
function made() {
  let time = 0
  const pause = vi.fn(async () => {})
  const onnight = vi.fn()
  return { work: new NightWork({ pause, now: () => (time += 5), onnight }), pause, onnight }
}

test('gives each night what clearTargets gives, pausing on the way', async () => {
  const { work, pause, onnight } = made()
  expect(work.get(key, '2027-01-05')).toBeUndefined()
  await work.run(targets, options, dates)
  expect(pause.mock.calls.length).toBeGreaterThan(10)
  expect(onnight).toHaveBeenCalledTimes(2)
  for (const date of dates) {
    const night = nightOf(date, site)
    const known = work.get(key, date)
    expect(known?.night).toEqual(night)
    if (night) expect(known?.rows.toSorted((a, b) => b.score.total - a.score.total)).toEqual(clearTargets(targets, { ...options, night }))
  }
})

test('works out only what is new when a night is ticked again or a scope is switched back', async () => {
  const { work, onnight } = made()
  await work.run(targets, options, dates)
  await work.run(targets, { ...options, rig: f10 }, dates)
  onnight.mockClear()
  await work.run(targets, options, dates.slice(1))
  // A copy counts as the same.
  await work.run(targets, structuredClone(options), dates)
  expect(onnight).not.toHaveBeenCalled()
  await work.run(targets, options, [...dates, '2027-01-07'])
  expect(onnight).toHaveBeenCalledTimes(1)
})

test('forgets nothing it should: other trees and another site are other nights', () => {
  expect(NightWork.keyOf({ ...options, trees: [{ az: 0, alt: 21 }] })).not.toBe(key)
  expect(NightWork.keyOf({ ...options, site: { ...site, lat: 42 } })).not.toBe(key)
})

test('uses the moon of the site asked about', async () => {
  const { work } = made()
  await work.run(TARGETS, options, ['2027-01-25'])
  const moved = { ...options, site: { ...site, lat: 30, lon: -100 } }
  await work.run(TARGETS, moved, ['2027-01-25'])
  const night = nightOf('2027-01-25', moved.site)
  if (!night) throw new Error('never dark')
  const rows = work.get(NightWork.keyOf(moved), '2027-01-25')?.rows ?? []
  expect(rows.toSorted((a, b) => b.score.total - a.score.total)).toEqual(clearTargets(TARGETS, { ...moved, night }))
})

test('stops when told to, and keeps the nights it finished', async () => {
  const stop = new AbortController()
  const work = new NightWork({
    pause: async () => {},
    now: (() => {
      let time = 0
      return () => (time += 5)
    })(),
    onnight: () => stop.abort(),
  })
  await work.run(targets, options, dates, stop.signal)
  expect(dates.map((date) => !!work.get(key, date))).toEqual([true, false])
})

test('a night with no darkness has nothing, and is known', async () => {
  const { work } = made()
  const north = { ...options, site: { ...site, lat: 60 } }
  await work.run(targets, north, ['2027-06-21'])
  expect(work.get(NightWork.keyOf(north), '2027-06-21')).toEqual({ night: null, rows: [] })
})

test('forgets the night used longest ago when it has many', async () => {
  const { work } = made()
  const one = targets.slice(0, 1)
  const many = Array.from({ length: NIGHTS_REMEMBERED }, (_, i) => addDays('2027-01-05', i))
  await work.run(one, options, many)
  await work.run(one, options, ['2027-01-05'])
  await work.run(one, options, ['2027-12-01'])
  expect(['2027-01-05', '2027-01-06', '2027-12-01'].map((date) => !!work.get(key, date))).toEqual([true, false, true])
})
