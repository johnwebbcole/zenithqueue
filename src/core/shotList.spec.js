import { describe, expect, test } from 'vitest'
import { FILTERS, RIGS } from '../data/gear.js'
import { TARGETS } from '../data/targets.js'
import { shotsFor } from './frames.js'
import { GUESSES, countOptions } from './overhead.js'
import { shotList, shotListText, stretchRows, targetRows } from './shotList.js'
import { meridianCrossing, nightOf } from './sky.js'
import { targetNight } from './tonight.js'

/** @typedef {import('./shotList.js').ClearNight} ClearNight */

// City center, as published, and a made-up tree line.
const chicago = { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' }
const [edge, flt] = /** @type {[import('./gear.js').Rig, import('./gear.js').Rig]} */ (RIGS)
const [, broadband, dual] = /** @type {import('./gear.js').Filter[]} */ (FILTERS)
const known = (/** @type {string} */ id) =>
  /** @type {import('./target.js').Target} */ (TARGETS.find((target) => target.id === id))
const rosette = known('ngc2237')
const at = (/** @type {string} */ time) => new Date(`2027-01-09T${time}:00Z`)

const options = { subSec: 300, rig: flt, allowances: GUESSES }
/** @returns {import('./sky.js').ClearWindow} */
const clear = (/** @type {string} */ start, /** @type {string} */ end) => ({
  start: at(start),
  end: at(end),
  minutes: (+at(end) - +at(start)) / 60_000,
  endsBecause: 'trees',
})
const dark = { start: at('00:15'), end: at('11:40') }
/** @returns {ClearNight} */
const evening = (/** @type {import('./sky.js').ClearWindow[]} */ windows, /** @type {Partial<ClearNight>} */ more = {}) => ({
  date: '2027-01-08',
  night: dark,
  filter: dual,
  windows,
  crossing: null,
  ...more,
})

/** A real night from the sky, as a target's page passes it. */
function real(/** @type {string} */ id, /** @type {string} */ date, trees = [{ az: 0, alt: 20 }], filters = FILTERS) {
  const target = known(id)
  const night = nightOf(date, chicago)
  if (!night) throw new Error('never dark')
  const { filter, windows } = targetNight(target, { site: chicago, trees, rig: flt, filters, night })
  return { date, night, filter, windows, crossing: meridianCrossing(target, chicago, night) }
}

describe('shotList', () => {
  test('one stretch gives everything to set, with frames worked out by hand', () => {
    const { nights, frames, hours } = shotList([evening([clear('01:00', '05:05')], { crossing: at('04:00') })], options)
    // 245 minutes less 10 of setup, at 300 s and 8%: 14,100 / 324 = 43.5.
    expect(nights).toEqual([
      {
        date: '2027-01-08',
        why: null,
        frames: 43,
        hours: 43 / 12,
        stretches: [
          {
            start: at('01:00'),
            end: at('05:05'),
            endsBecause: 'trees',
            flipAt: at('04:00'),
            wait: 0,
            filter: dual,
            seconds: 300,
            frames: 43,
            hours: 43 / 12,
          },
        ],
      },
    ])
    expect([frames, hours]).toEqual([43, 43 / 12])
  })

  test('two stretches in one night share the refocuses, and the second gives the wait', () => {
    const windows = [clear('01:00', '05:00'), clear('06:00', '08:00')]
    const { nights } = shotList([evening(windows, { dropC: 6 })], options)
    // Three refocuses: two in the 4 hours, one in the 2. 240 - 10 - 6 = 224 and 120 - 10 - 3 = 107 minutes, at 5.4 each.
    expect(nights[0]?.stretches.map(({ frames, wait }) => [frames, wait])).toEqual([[41, 0], [19, 60]])
    expect(nights[0]?.frames).toBe(60)
    expect(nights[0]?.hours).toBe(5)
  })

  test('leaves out a stretch of 85 minutes and keeps one of 90', () => {
    const { nights } = shotList([evening([clear('01:00', '02:25'), clear('03:00', '04:30')])], options)
    expect(nights[0]?.stretches.map(({ start, wait }) => [start, wait])).toEqual([[at('03:00'), 0]])
    expect(shotList([evening([clear('01:00', '02:25')])], options).nights[0]).toMatchObject({ why: 'short', stretches: [], frames: 0 })
  })

  test('gives the flip only to the stretch it falls in', () => {
    const windows = [clear('01:00', '03:00'), clear('04:00', '06:00')]
    const flips = (/** @type {Date | null} */ crossing) =>
      shotList([evening(windows, { crossing })], options).nights[0]?.stretches.map(({ flipAt }) => flipAt)
    expect(flips(at('05:00'))).toEqual([null, at('05:00')])
    expect(flips(at('03:30'))).toEqual([null, null])
    expect(flips(null)).toEqual([null, null])
  })

  test('says why a night gives nothing', () => {
    const why = (/** @type {Partial<ClearNight>} */ more) => shotList([evening([], more)], options).nights[0]?.why
    expect(why({ night: null })).toBe('dark')
    expect(why({ filter: undefined })).toBe('filter')
    expect(why({})).toBe('short')
    // As it comes from the sky: a galaxy with nothing but a dual-band filter in the wheel.
    const narrow = FILTERS.map((filter) => ({ ...filter, passes: filter.passes.filter((band) => band !== 'broadband') }))
    expect(shotList([real('m81', '2027-01-08', undefined, narrow)], options).nights[0]?.why).toBe('filter')
  })

  test('has nothing for a broadband target while a full moon is up', () => {
    expect(shotList([real('m81', '2027-01-22')], options).nights[0]).toMatchObject({ why: 'short', frames: 0 })
    expect(shotList([real('m81', '2027-01-08')], options).nights[0]?.why).toBe(null)
  })

  test('counts as Tonight does for the same times', () => {
    const measured = { setupMin: 15, gapSec: 12, refocusMin: 5 }
    for (const rig of [edge, flt]) {
      for (const allowances of [GUESSES, measured]) {
        for (const [subSec, dropC] of /** @type {const} */ ([[300, 0], [120, 8], [600, 3]])) {
          const night = { ...real('ngc2237', '2027-01-08'), dropC }
          const usable = night.windows.filter(({ minutes }) => minutes >= 90)
          const expected = shotsFor(usable, countOptions({ subSec, dropC, rig, allowances })).map(({ frames }) => frames)
          const { nights } = shotList([night], { subSec, rig, allowances })
          expect(expected[0]).toBeGreaterThan(0)
          expect(nights[0]?.stretches.map(({ frames }) => frames)).toEqual(expected)
        }
      }
    }
  })

  test('adds several nights up, each with its own drop', () => {
    const windows = [clear('01:00', '05:05')]
    const list = shotList(
      [evening(windows), evening([], { date: '2027-01-09' }), evening(windows, { date: '2027-01-10', dropC: 4 })],
      options,
    )
    expect(list.nights.map(({ date, frames }) => [date, frames])).toEqual([
      ['2027-01-08', 43],
      ['2027-01-09', 0],
      ['2027-01-10', 42],
    ])
    expect(list.frames).toBe(85)
    expect(list.hours).toBeCloseTo(85 / 12)
  })

  test('has no nights and no totals for an empty list', () => {
    expect(shotList([], options)).toEqual({ nights: [], frames: 0, hours: 0 })
  })

  test('counts real time across a daylight saving change', () => {
    // Clocks go back at 2 AM on November 7, 2027, so 12:30 AM to 3:00 AM lasts 3.5 hours.
    const [start, end] = [new Date('2027-11-07T05:30:00Z'), new Date('2027-11-07T09:00:00Z')]
    const window = { start, end, minutes: 210, endsBecause: /** @type {const} */ ('dawn') }
    const { nights } = shotList([evening([window], { date: '2027-11-06' })], options)
    const [stretch] = nights[0]?.stretches ?? []
    // 200 minutes at 5.4 each.
    expect(stretch?.frames).toBe(37)
    expect(stretch && stretchRows(stretch, { tz: chicago.tz, minAltDeg: 30 }).slice(0, 2)).toEqual([
      { label: 'Start', value: '12:30 AM' },
      { label: 'Stop', value: '3:00 AM, at dawn' },
    ])
  })
})

describe('targetRows', () => {
  const rows = (/** @type {string} */ id, rig = flt, /** @type {number | undefined} */ angle = undefined) =>
    Object.fromEntries(targetRows(known(id), { rig, angle }).map(({ label, value }) => [label, value]))

  test('gives the position, size, names and type in words', () => {
    // The frame is 6248 by 4176 pixels of 1.795 arcseconds: 187 by 125 arcminutes. 78 / 125 = 62%.
    expect(rows('ngc2237')).toEqual({
      'Camera angle': 'none set. It is round, so any angle suits it',
      RA: '06h 31m 56s (J2000)',
      Dec: '+04° 56′ 35″ (J2000)',
      Size: '78 × 78 arcminutes, 62% of the frame’s short side',
      'Also called': 'NGC 2237',
      Type: 'Emission nebula',
    })
  })

  test('says a target larger than the frame needs a mosaic', () => {
    expect(rows('ngc2237', edge).Size).toBe('78 × 78 arcminutes, larger than the frame: one picture holds only part, so it needs a mosaic')
  })

  test('takes the angle saved, else the one that fits, else says there is none', () => {
    expect(rows('m31', flt, 0)['Camera angle']).toBe('0°, as you set it (top of the frame, north through east)')
    expect(rows('m31')['Camera angle']).toMatch(/^125°, to fit the long side at 35°/)
    expect(rows('m8')['Camera angle']).toBe('none set')
  })
})

describe('shotListText', () => {
  const text = (/** @type {ClearNight[]} */ nights, more = {}) =>
    shotListText(rosette, shotList(nights, options), { rig: flt, tz: chicago.tz, ...more })

  test('has every fact, and nothing about the site', () => {
    const body = text([evening([clear('01:00', '05:05')], { crossing: at('04:00') })], {
      angle: 40,
      progress: { hours: 4.5, goalHours: 10 },
    })
    expect(body).toBe(`Rosette Nebula

Evening of Jan 8, 2027
Scope: FLT 91 + 0.8x
Start: 7:00 PM
Stop: 11:05 PM, when it goes behind the trees
Meridian flip: 10:00 PM
Filter: Optolong L-eXtreme
Exposure: 300 s × 43 frames
Adds up to: 3.5 h of exposure
Goal: 5.5 h to go, 2 h after this

Camera angle: 40°, as you set it (top of the frame, north through east)
RA: 06h 31m 56s (J2000)
Dec: +04° 56′ 35″ (J2000)
Size: 78 × 78 arcminutes, 62% of the frame’s short side
Also called: NGC 2237
Type: Emission nebula`)
    expect(body).not.toMatch(/Chicago|America|41\.8|87\.6/)
  })

  test('numbers the stretches of a night, with the wait and a total', () => {
    const body = text([evening([clear('01:00', '05:00'), clear('06:00', '08:00')])])
    expect(body).toContain('Stretch 1 of 2\nStart: 7:00 PM')
    expect(body).toContain('Stretch 2 of 2\nStart: 12:00 AM, 60 minutes (3600 seconds) after the last one stops')
    expect(body).toContain('In all: 62 frames, 5.1 h of exposure')
  })

  test('heads each night, says which give nothing, and totals them', () => {
    const body = text([evening([clear('01:00', '05:05')]), evening([], { date: '2027-01-09' })])
    expect(body).toContain('Evening of Fri, Jan 8, 2027')
    expect(body).toContain('Evening of Sat, Jan 9, 2027\nNot clear for 90 minutes in one stretch')
    expect(body).toContain('In all: 43 frames, 3.5 h of exposure, on 1 of 2 nights')
    expect(body.match(/Scope:/g)).toHaveLength(1)
  })

  test('says when the goal is reached, now or by these frames, and leaves it out with none', () => {
    const night = [evening([clear('01:00', '05:05')])]
    expect(text(night, { progress: { hours: 8, goalHours: 10 } })).toContain('Goal: 2 h to go, reached with this')
    expect(text(night, { progress: { hours: 10, goalHours: 10 } })).toContain('Goal: reached')
    expect(text(night, { progress: { hours: 8 } })).not.toContain('Goal')
  })
})

test('a broadband filter is counted with the times it is given', () => {
  const { nights } = shotList([evening([clear('01:00', '05:05')], { filter: broadband })], options)
  expect(nights[0]?.stretches[0]?.filter).toBe(broadband)
})
