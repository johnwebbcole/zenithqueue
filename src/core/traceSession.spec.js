import { describe, expect, test } from 'vitest'
import { brightObjectAt, brightObjects, sunAim } from './brightObjects.js'
import { declination } from './declination.js'
import { wrap360 } from './trace.js'
import {
  beginTrace,
  canFinish,
  describeDirection,
  describeGap,
  describeShift,
  describeTraced,
  mustRaise,
  nearSun,
  traceBlocker,
  traceStep,
  tracedPoints,
} from './traceSession.js'

/** @typedef {import('./traceSession.js').TraceSession} TraceSession */
/** @typedef {import('./traceSession.js').TraceEvent} TraceEvent */

const chicago = { name: 'Chicago', lat: 41.9, lon: -87.6, elevM: 180, tz: 'America/Chicago' }
/** Where a compass points almost 15° east of true north. */
const seattle = { name: 'Seattle', lat: 47.6, lon: -122.3, elevM: 50, tz: 'America/Los_Angeles' }
/** The sun is up and the moon is far below the horizon at both. */
const DAY = new Date('2027-06-21T16:00:00Z')
/** Dark at both, with stars up. */
const NIGHT = new Date('2027-01-08T06:00:00Z')

/** A trace being driven, in the phone's own headings. */
class Drive {
  t = 0
  /** @param {import('./sky.js').Site} site @param {number} [deg]  a declination in place of the site's */
  constructor(site = chicago, deg) {
    /** @type {TraceSession} */
    this.now = beginTrace(site, DAY)
    if (deg !== undefined) this.now = { ...this.now, declination: deg }
  }
  /** @param {TraceEvent} event */
  send(event) {
    this.now = traceStep(this.now, event)
    return this
  }
  /** Hold still for a second. @param {number | null} heading @param {number} height @param {'known' | 'hold-flat' | 'none'} [north] */
  aim(heading, height, north = 'known') {
    for (let i = 0; i < 20; i++) this.send({ type: 'aim', aim: { t: (this.t += 50), heading, height, north } })
    return this
  }
  /** @param {[number, number][]} marks */
  mark(...marks) {
    for (const [heading, height] of marks) this.aim(heading, height).send({ type: 'mark' })
    return this
  }
}
const tracing = (/** @type {number} */ deg = 0) => new Drive(chicago, deg).send({ type: 'start' })
/** @type {[number, number][]} */
const ROUND = Array.from({ length: 18 }, (_, i) => [i * 20, 10])
const near = (/** @type {number} */ n) => expect.closeTo(n, 6)

describe('finding north', () => {
  test('one that knows north goes straight to marking', () => {
    const drive = tracing()
    expect(drive.now.step).toBe('find-north')
    expect(drive.aim(0, 0).now.step).toBe('mark')
  })
  test('one that must be held flat waits, then asks to be raised', () => {
    const drive = tracing().aim(null, -90, 'hold-flat')
    expect(drive.now).toMatchObject({ step: 'find-north', north: 'hold-flat' })
    drive.aim(null, -85)
    expect(drive.now.step).toBe('mark')
    expect(mustRaise(drive.now)).toBe(true)
    expect(mustRaise(drive.aim(10, 20).now)).toBe(false)
  })
  test('a device with no direction never gets to marking', () => {
    expect(tracing().aim(null, 20, 'none').send({ type: 'mark' }).now).toMatchObject({ step: 'find-north', north: 'none', marks: [] })
  })
  test('losing north in the middle comes back here and keeps the marks', () => {
    const drive = tracing().mark([10, 20], [40, 25]).aim(null, 0, 'hold-flat')
    expect(drive.now).toMatchObject({ step: 'find-north', marks: [{ az: near(10) }, { az: near(40) }] })
    expect(drive.aim(50, 10).now).toMatchObject({ step: 'mark', marks: { length: 2 } })
  })
  test('so does the sensors stopping, and no reading from before is used after', () => {
    const drive = tracing().mark([10, 20]).aim(100, 80).send({ type: 'aim', aim: null })
    expect(drive.now).toMatchObject({ step: 'find-north', north: null, recent: [] })
    drive.send({ type: 'aim', aim: { t: drive.t + 1, heading: 50, height: 5, north: 'known' } }).send({ type: 'mark' })
    expect(drive.now.marks.at(-1)).toMatchObject({ az: near(50), alt: near(5) })
  })
  test('a trace with enough marks can still be finished while north is lost', () => {
    const drive = tracing().mark(...ROUND).aim(null, 0, 'hold-flat').send({ type: 'finish', date: DAY })
    expect(drive.now.step).toBe('done')
  })
})

describe('marking', () => {
  test('Finish is refused with 2 marks and allowed with 3', () => {
    const drive = tracing().mark([0, 10], [100, 10])
    expect(canFinish(drive.now)).toBe(false)
    expect(drive.send({ type: 'finish', date: DAY }).now.step).toBe('mark')
    drive.mark([200, 10])
    expect(canFinish(drive.now)).toBe(true)
    expect(drive.send({ type: 'finish', date: DAY }).now.step).toBe('gaps')
  })
  test('three marks on one treetop are one point, and not enough', () => {
    expect(canFinish(tracing().mark([50, 10], [50.2, 11], [50.4, 12]).now)).toBe(false)
  })
  test('Undo with no marks does nothing, and otherwise takes back the last', () => {
    const drive = tracing().aim(0, 0)
    const before = drive.now
    expect(drive.send({ type: 'undo' }).now).toBe(before)
    expect(drive.mark([10, 20], [40, 25]).send({ type: 'undo' }).now.marks).toMatchObject([{ az: near(10) }])
  })
  test('marks out of order, and a second pass, give a sorted line with the later height', () => {
    const drive = tracing().mark([200, 10], [350, 20], [100, 30], [200.5, 15])
    expect(tracedPoints(drive.now)).toEqual([
      { az: near(100), alt: near(30) },
      { az: near(200.5), alt: near(15) },
      { az: near(350), alt: near(20) },
    ])
  })
  test('straight up and straight down are refused, saying which', () => {
    const drive = tracing().aim(null, 89).send({ type: 'mark' })
    expect(drive.now).toMatchObject({ marks: [], notice: expect.stringContaining('straight up') })
    expect(drive.aim(null, -89).send({ type: 'mark' }).now).toMatchObject({ marks: [], notice: expect.stringContaining('straight down') })
  })
  test('gaps are named, and can be gone back to or passed', () => {
    const drive = tracing().mark([10, 5], [30, 5], [50, 5]).send({ type: 'finish', date: DAY })
    expect(drive.now.step).toBe('gaps')
    expect(describeGap({ from: 50, to: 10 })).toBe('Nothing between 50° and 10°, going through north.')
    expect(describeGap({ from: 80, to: 190 })).toBe('Nothing between 80° and 190°.')
    expect(drive.send({ type: 'keep-marking' }).now.step).toBe('mark')
    drive.send({ type: 'finish', date: DAY }).send({ type: 'finish-anyway', date: DAY })
    expect(drive.now.step).toBe('done')
  })
})

describe('the compass correction', () => {
  test('with a declination of −4°, a mark at 100° is saved at 96°, and shown there', () => {
    const drive = tracing(-4).mark([100, 10])
    expect(drive.now.notice).toBe('Marked 96° (east), 10° high.')
    expect(drive.now.recent.at(-1)?.heading).toBeCloseTo(96, 6)
    drive.mark([200, 10], [300, 10]).send({ type: 'finish', date: DAY }).send({ type: 'finish-anyway', date: DAY })
    expect(drive.now.result?.points.map(({ az }) => az)).toEqual([near(96), near(196), near(296)])
  })
  test('the site’s own is used, once, where it is large', () => {
    const { deg } = declination(seattle, DAY)
    expect(deg).toBeGreaterThan(14)
    const drive = new Drive(seattle).send({ type: 'start' }).mark([350, 10], [100, 10], [200, 10])
    expect(tracedPoints(drive.now).map(({ az }) => az)).toEqual([near(350 + deg - 360), near(100 + deg), near(200 + deg)])
  })
  test('the sun warning compares with the true direction', () => {
    const { deg } = declination(seattle, DAY)
    const sun = sunAim(seattle, DAY)
    const drive = new Drive(seattle).send({ type: 'start' }).aim(wrap360(sun.az - deg), sun.alt)
    const at = drive.now.recent.at(-1) ?? null
    expect(at?.heading).toBeCloseTo(sun.az, 6)
    expect(nearSun(sun, at)).toBe(true)
  })
})

describe('warning of the sun', () => {
  const at = (/** @type {number | null} */ heading, /** @type {number} */ height) => ({ t: 0, heading, height })
  test('within 15° while it is up, across north too', () => {
    expect(nearSun({ az: 355, alt: 20 }, at(5, 20))).toBe(true)
    expect(nearSun({ az: 180, alt: 20 }, at(180, 34))).toBe(true)
    expect(nearSun({ az: 180, alt: 20 }, at(180, 36))).toBe(false)
    expect(nearSun({ az: 180, alt: 0 }, at(200, 0))).toBe(false)
  })
  test('not once it has set, nor with no direction', () => {
    expect(nearSun({ az: 180, alt: -1 }, at(180, 0))).toBe(false)
    expect(nearSun({ az: 180, alt: 20 }, at(null, 20))).toBe(false)
    expect(nearSun({ az: 180, alt: 20 }, null)).toBe(false)
  })
})

describe('checking north', () => {
  const first = brightObjects(chicago, NIGHT, ROUND.map(([az, alt]) => ({ az, alt })))[0]
  if (!first) throw new Error('Nothing is up')
  const star = first
  /** A finished round at night, with the star chosen, and the phone `off` degrees from where it is. */
  const checked = (/** @type {number} */ off, deg = 0, lift = 0) =>
    tracing(deg)
      .mark(...ROUND)
      .send({ type: 'finish', date: NIGHT })
      .send({ type: 'choose', id: star.id })
      .aim(wrap360(star.az - deg - off), star.alt - lift)
      .send({ type: 'check', date: NIGHT })

  test('by day with the moon down it goes straight past, says why, and still saves', () => {
    const drive = tracing(-4).mark(...ROUND).send({ type: 'finish', date: DAY })
    expect(drive.now).toMatchObject({ step: 'done', result: { compassNorth: true, noCheck: 'daylight', points: { length: 18 } } })
  })
  test('Skip saves a trace marked as from the compass, with the declination applied', () => {
    const drive = tracing(-4).mark(...ROUND).send({ type: 'finish', date: NIGHT })
    expect(drive.now.step).toBe('check-north')
    drive.send({ type: 'skip' })
    expect(drive.now.result).toEqual({ points: expect.any(Array), compassNorth: true })
    expect(drive.now.result?.points[0]).toEqual({ az: near(16), alt: near(10) })
  })
  test.each([0, -4, 14.8])('a star 5° clockwise of the trace turns every point 5°, with a declination of %d°', (deg) => {
    const drive = checked(5, deg, 0.6)
    expect(drive.now.proposal).toMatchObject({ large: false, shift: { az: near(5), alt: near(0.6) } })
    drive.send({ type: 'accept' })
    expect(drive.now.step).toBe('done')
    expect(drive.now.result).not.toHaveProperty('compassNorth')
    const expected = ROUND.map(([az]) => wrap360(az + deg + 5)).sort((a, b) => a - b)
    expect(drive.now.result?.points).toEqual(expected.map((az) => ({ az: near(az), alt: near(10.6) })))
  })
  test('a turn of 40° asks first, and can be tried again', () => {
    const drive = checked(40)
    expect(drive.now).toMatchObject({ step: 'check-north', proposal: { large: true }, result: null })
    expect(drive.send({ type: 'retry' }).now).toMatchObject({ step: 'check-north', target: star.id, proposal: null })
  })
  test('losing north while aiming comes back to the same star, and Skip still works', () => {
    const drive = checked(5).send({ type: 'retry' }).aim(null, 0, 'hold-flat')
    expect(drive.now).toMatchObject({ step: 'find-north', resume: 'check-north' })
    const skipped = traceStep(drive.now, { type: 'skip' })
    expect(skipped.result?.compassNorth).toBe(true)
    expect(drive.aim(0, 0).now).toMatchObject({ step: 'check-north', target: star.id })
  })
  test('losing north while the list is on show changes nothing until one is chosen', () => {
    const drive = tracing().mark(...ROUND).send({ type: 'finish', date: NIGHT }).aim(null, 0, 'hold-flat')
    expect(drive.now.step).toBe('check-north')
    expect(drive.send({ type: 'choose', id: star.id }).now.step).toBe('find-north')
    expect(drive.send({ type: 'back' }).now).toMatchObject({ step: 'check-north', target: null })
  })
  test('the star is taken where it is at the moment of the mark', () => {
    const later = new Date(+NIGHT + 20 * 60_000)
    const then = brightObjectAt(star.id, chicago, later)
    const drive = checked(0).send({ type: 'retry' }).send({ type: 'check', date: later })
    expect(drive.now.proposal?.shift.az).toBeCloseTo((then?.az ?? 0) - star.az, 6)
    expect(brightObjectAt('nothing', chicago, later)).toBeNull()
  })
})

describe('wording', () => {
  test('directions', () => {
    expect(describeDirection(143.2, 31.8)).toBe('143° (southeast), 32° high')
    expect(describeDirection(359.7, -0.2)).toBe('0° (north), 0° high')
    expect(describeDirection(90, -5)).toBe('90° (east), 5° below level')
  })
  test('what a check did', () => {
    expect(describeShift({ az: 4, alt: 0.6 }, 'Moon')).toBe('Turned 4° clockwise and raised 0.6° to match the moon.')
    expect(describeShift({ az: -4.26, alt: -0.02 }, 'Vega')).toBe('Turned 4.3° counterclockwise to match Vega.')
    expect(describeShift({ az: 0, alt: -1 }, 'Vega')).toBe('Lowered 1° to match Vega.')
    expect(describeShift({ az: 0.01, alt: 0 }, 'Vega')).toBe('Already matches Vega.')
  })
  test('a trace with no check is ready to use, not lacking', () => {
    const points = tracedPoints(tracing().mark(...ROUND).now)
    const skipped = describeTraced({ points, compassNorth: true })
    expect(skipped).toBe('Traced with 18 points, and ready to use. North is from the compass.')
    const passed = describeTraced({ points, compassNorth: true, noCheck: 'daylight' })
    expect(passed).toMatch(/ready to use\..*optional/)
    expect(describeTraced({ points, shift: { az: 4, alt: 0 }, checkedOn: 'Vega' })).toMatch(/Turned 4° clockwise to match Vega/)
  })
  test('why a device can’t trace', () => {
    const support = { secure: true, camera: true, motion: true }
    expect(traceBlocker({ site: chicago, support })).toBe('')
    expect(traceBlocker({ site: null, support })).toBe('Set your site first.')
    expect(traceBlocker({ site: chicago, support: { ...support, secure: false } })).toMatch(/secure page/)
    expect(traceBlocker({ site: null, support: { ...support, camera: false } })).toMatch(/camera/)
    expect(traceBlocker({ site: chicago, support: { ...support, motion: false } })).toMatch(/motion sensors/)
  })
})

test('an event that belongs to another step does nothing', () => {
  const { now } = new Drive()
  for (const type of /** @type {const} */ (['mark', 'undo', 'keep-marking', 'back', 'retry', 'accept', 'skip'])) {
    expect(traceStep(now, { type }), type).toBe(now)
  }
})
