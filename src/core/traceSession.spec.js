import { describe, expect, test } from 'vitest'
import { brightObjectAt, brightObjects, sunAim } from './brightObjects.js'
import { declination } from './declination.js'
import { PICTURE_AGE_MS, READINGS_A_PICTURE, READING_MS, poseAt } from './fixtures/latePictures.js'
import { below, drawFrame, flat, leaves } from './fixtures/madeUpFrames.js'
import { treeAltitude } from './horizon.js'
import { findSkyline } from './skyline.js'
import { pixelAim } from './sweep.js'
import { cameraDirection, rotationMatrix, turnBetween, turnMatrix, wrap360 } from './trace.js'
import { beginTripod } from './tripod.js'
import {
  EARLY_FRAMES,
  beginCheck,
  beginTrace,
  canFinish,
  describeDirection,
  describeChecked,
  describeGap,
  describeShift,
  describeSweep,
  describeTraced,
  describeUrgent,
  goesRound,
  heldAt,
  howMade,
  measureProgress,
  missingParts,
  mustRaise,
  nearSun,
  traceBlocker,
  traceGaps,
  traceStep,
  tracedPoints,
  wantsFrames,
  whyNoLaterCheck,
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
const tracing = (/** @type {number} */ deg = 0) => new Drive(chicago, deg).send({ type: 'start' }).send({ type: 'by-hand' })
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
    expect(drive.send({ type: 'keep-going' }).now.step).toBe('mark')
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
    const drive = new Drive(seattle).send({ type: 'start' }).send({ type: 'by-hand' }).mark([350, 10], [100, 10], [200, 10])
    expect(tracedPoints(drive.now).map(({ az }) => az)).toEqual([near(350 + deg - 360), near(100 + deg), near(200 + deg)])
  })
  test('the sun warning compares with the true direction', () => {
    const { deg } = declination(seattle, DAY)
    const sun = sunAim(seattle, DAY)
    const drive = new Drive(seattle).send({ type: 'start' }).send({ type: 'by-hand' }).aim(wrap360(sun.az - deg), sun.alt)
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

describe('checking north later, on a saved tree line', () => {
  /** A made-up mask, with more points close together than a trace would be thinned to. */
  const saved = [
    { az: 10, alt: 12 },
    { az: 11, alt: 12 },
    { az: 12, alt: 12 },
    { az: 200, alt: 30 },
    { az: 357, alt: 8 },
  ]
  const first = brightObjects(chicago, NIGHT, saved)[0]
  if (!first) throw new Error('Nothing is up')
  const star = first

  /**
   * A check with the phone's compass reading `off` degrees short of where the star is. The compass
   * reads from magnetic north, so it also reads less by the declination.
   */
  function check(/** @type {number} */ off, deg = -4) {
    const drive = new Drive(chicago)
    drive.now = { ...beginCheck(chicago, NIGHT, saved), declination: deg }
    return drive
      .send({ type: 'start' })
      .aim(0, 0)
      .send({ type: 'choose', id: star.id })
      .aim(wrap360(star.az - deg - off), star.alt)
      .send({ type: 'check', date: NIGHT })
  }

  test('finds north, then lists what is up, with no tracing first', () => {
    const drive = new Drive()
    drive.now = beginCheck(chicago, NIGHT, saved)
    expect(drive.now.step).toBe('intro')
    expect(drive.send({ type: 'start' }).now.step).toBe('find-north')
    expect(drive.aim(null, -90, 'hold-flat').now.step).toBe('find-north')
    expect(drive.aim(0, 0).now).toMatchObject({ step: 'check-north', target: null, marks: [] })
    expect(wantsFrames(drive.now)).toBe(false)
  })
  test('takes the declination from the site once', () => {
    expect(beginCheck(chicago, NIGHT, saved).declination).toBeCloseTo(declination(chicago, NIGHT).deg, 6)
    expect(declination(chicago, NIGHT).deg).toBeLessThan(-3)
  })
  test('an object 5° clockwise turns every point 5°, not 1° or 9°, and none is dropped', () => {
    const drive = check(5)
    expect(drive.now.proposal).toMatchObject({ large: false, shift: { az: near(5), alt: near(0) } })
    drive.send({ type: 'accept' })
    expect(drive.now.result).toEqual({
      points: [
        { az: near(2), alt: near(8) },
        { az: near(15), alt: near(12) },
        { az: near(16), alt: near(12) },
        { az: near(17), alt: near(12) },
        { az: near(205), alt: near(30) },
      ],
      shift: { az: near(5), alt: near(0) },
      checkedOn: star.name,
    })
  })
  test('there is no Skip, and nothing to mark or finish', () => {
    const drive = check(5).send({ type: 'retry' }).send({ type: 'back' })
    for (const event of /** @type {TraceEvent[]} */ ([{ type: 'skip' }, { type: 'mark' }, { type: 'finish', date: NIGHT }, { type: 'accept' }])) {
      expect(traceStep(drive.now, event)).toBe(drive.now)
    }
  })
  test('says why it can’t be done now, and when to try', () => {
    expect(whyNoLaterCheck(chicago, NIGHT, saved)).toBe('')
    expect(whyNoLaterCheck(chicago, DAY, saved)).toContain('Stars can be used once it is dark.')
    // Trees to 89° all round leave nothing clear of them.
    const walled = [{ az: 0, alt: 89 }, { az: 180, alt: 89 }]
    expect(whyNoLaterCheck(chicago, NIGHT, walled)).toContain('Try again later tonight or on another night.')
  })
  test('says what changed', () => {
    expect(describeChecked({ az: 4, alt: 0.6 }, 'Moon')).toBe('North checked. Turned 4° clockwise and raised 0.6° to match the moon.')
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
  test('why a device can’t trace, and whether a site would settle it', () => {
    const support = { secure: true, camera: true, motion: true }
    const device = (/** @type {RegExp} */ reason) => ({ kind: 'device', reason: expect.stringMatching(reason) })
    expect(traceBlocker({ site: chicago, support })).toBeNull()
    expect(traceBlocker({ site: null, support })).toEqual({ kind: 'site', reason: 'Set your site first.' })
    expect(traceBlocker({ site: chicago, support: { ...support, secure: false } })).toEqual(device(/secure page/))
    expect(traceBlocker({ site: null, support: { ...support, camera: false } })).toEqual(device(/camera/))
    expect(traceBlocker({ site: chicago, support: { ...support, motion: false } })).toEqual(device(/motion sensors/))
  })
})

test('an event that belongs to another step does nothing', () => {
  const { now } = new Drive()
  for (const type of /** @type {const} */ (['mark', 'undo', 'keep-going', 'back', 'retry', 'accept', 'skip'])) {
    expect(traceStep(now, { type }), type).toBe(now)
  }
})

describe('sweeping', () => {
  const RAD = Math.PI / 180
  const [WIDTH, HEIGHT] = [48, 160]
  /** For a frame that sees 60° from top to bottom. */
  const FOCAL = HEIGHT / 2 / Math.tan(30 * RAD)
  const trees = (/** @type {number} */ az) => 22 + 6 * Math.sin(2 * az * RAD) + 3 * Math.cos(5 * az * RAD)

  /** A phone upright in the hand, with a camera on a made-up yard. Directions here are true. */
  class Camera extends Drive {
    heading = 0
    height = 15
    /** @type {(az: number) => number} */
    yard = trees
    /** @type {'dark' | 'glare' | null} */
    why = null
    drawn = false
    /** Its latest readings, oldest first. @type {import('./fixtures/latePictures.js').Pose[]} */
    poses = []
    /** @param {import('./sky.js').Site} [site] @param {number} [deg] */
    constructor(site, deg) {
      super(site, deg)
      this.send({ type: 'start' })
    }
    /** The sensors measure from magnetic north. */
    read() {
      const matrix = rotationMatrix(this.now.declination - this.heading, 90 + this.height, 0)
      const heading = wrap360(this.heading - this.now.declination)
      this.send({ type: 'aim', aim: { t: this.t, heading, height: this.height, matrix, north: 'known' } })
      this.poses = [...this.poses.slice(-READINGS_A_PICTURE), { t: this.t, heading: this.heading, height: this.height }]
    }
    /** What the camera sees, which is where the phone was a moment ago. */
    look() {
      const { heading, height } = poseAt(this.poses, this.t - PICTURE_AGE_MS)
      const matrix = rotationMatrix(-heading, 90 + height, 0)
      const isGround = (/** @type {number} */ x, /** @type {number} */ y) => {
        const aim = pixelAim(matrix, FOCAL, x, y, WIDTH, HEIGHT)
        return aim.height < this.yard(aim.heading ?? 0)
      }
      if (this.why) return { rows: new Array(WIDTH).fill(null), sure: 0, why: this.why }
      if (this.drawn) {
        // Drawing asks about 30,720 points a frame, too many to aim each one. It only looks at
        // heights 0.25, 0.75, 1.25 and so on, at two places across each column, and ground goes all
        // the way down, so find the first of those heights that is ground once for each place.
        /** @type {Map<number, number>} */
        const tops = new Map()
        const firstGround = (/** @type {number} */ x) => {
          let [low, high] = [0, 2 * HEIGHT]
          while (low < high) {
            const i = (low + high) >> 1
            if (isGround(x, i / 2 + 0.25)) high = i
            else low = i + 1
          }
          return low / 2 + 0.25
        }
        const top = (/** @type {number} */ x) => {
          const found = tops.get(x) ?? firstGround(x)
          tops.set(x, found)
          return found
        }
        const ground = below(top, leaves([18, 32, 14], [52, 84, 38]))
        return findSkyline(drawFrame({ width: WIDTH, height: HEIGHT, sky: flat([120, 165, 220]), things: [ground], noise: 3, seed: this.t }))
      }
      const rows = Array.from({ length: WIDTH }, (_, x) => {
        let [low, high] = [0, HEIGHT]
        while (high - low > 0.01) {
          const y = (low + high) / 2
          if (isGround(x + 0.5, y)) high = y
          else low = y
        }
        return high < 0.02 ? 0 : low > HEIGHT - 0.02 ? HEIGHT : high
      })
      return { rows, sure: 1, why: null }
    }
    /** Move there, with 60 readings a second and a frame every 200 ms. @param {number} heading @param {number} height @param {number} ms */
    move(heading, height, ms) {
      const [t0, h0, e0] = [this.t, this.heading, this.height]
      const steps = Math.round(ms / READING_MS)
      for (let i = 1; i <= steps; i++) {
        this.t = t0 + i * READING_MS
        this.heading = h0 + ((heading - h0) * i) / steps
        this.height = e0 + ((height - e0) * i) / steps
        this.read()
        if (i % READINGS_A_PICTURE === 0) this.frame()
      }
      return this
    }
    frame() {
      return this.send({ type: 'frame', frame: { t: this.t, width: WIDTH, height: HEIGHT, angle: 0, skyline: this.look() } })
    }
    /** Tilt until the field of view is known. */
    measure() {
      return this.move(this.heading, 15, 500).move(this.heading, 26, 3000).move(this.heading, 15, 3000).move(this.heading, 26, 3000)
    }
    /** Turn at 8° a second. @param {number} to @param {number} [rate] */
    turn(to, rate = 8) {
      return this.move(to, this.height, (Math.abs(to - this.heading) / rate) * 1000)
    }
  }
  const sweeping = (/** @type {number} */ from = 0, deg = 0) => {
    const camera = new Camera(chicago, deg)
    camera.heading = from
    return camera.measure()
  }
  // Paired with the reading taken as it is read, a picture was up to 0.4° out (#212).
  test.each([10, -10])('a turn at %d° a second doesn’t put directions out, though each picture is a little old', (rate) => {
    const camera = sweeping()
    const from = camera.heading
    camera.turn(from + rate * 3, 10)
    const shown = poseAt(camera.poses, camera.t - PICTURE_AGE_MS)
    const held = heldAt(camera.now.recent, camera.t)
    const seen = cameraDirection(held?.matrix ?? rotationMatrix(0, 0, 0))
    expect(Math.abs(turnBetween(seen.heading ?? NaN, shown.heading))).toBeLessThan(0.1)
    // And so in the picture, where the skyline is drawn.
    const matrix = rotationMatrix(-shown.heading, 90 + shown.height, 0)
    camera.now.look?.aims?.forEach((aim, column) => {
      const row = camera.now.look?.rows[column] ?? NaN
      const { heading, height } = pixelAim(matrix, camera.now.focal ?? NaN, column + 0.5, row, WIDTH, HEIGHT)
      expect(Math.abs(turnBetween(aim?.az ?? NaN, heading ?? NaN)), `column ${column}`).toBeLessThan(0.1)
      expect(Math.abs((aim?.alt ?? NaN) - height), `column ${column}`).toBeLessThan(0.1)
    })
    expect(camera.now.look?.aims).toHaveLength(WIDTH)
  })
  test('nor does a tilt, up or down', () => {
    const camera = sweeping()
    for (const height of [16, 26]) {
      camera.move(camera.heading, height, 1000)
      const shown = poseAt(camera.poses, camera.t - PICTURE_AGE_MS)
      expect(Math.abs((heldAt(camera.now.recent, camera.t)?.height ?? NaN) - shown.height)).toBeLessThan(0.1)
    }
  })

  const degrees = (/** @type {TraceSession} */ session) =>
    session.found.flatMap((samples, az) => (samples.length ? [az] : []))

  // In a real trace it was a step of its own, which failed 8 times running (#213).
  describe('measuring the picture', () => {
    const off = (/** @type {Camera} */ camera) => Math.abs((camera.now.focal ?? 0) / FOCAL - 1)
    test('is part of the sweep, which starts as soon as north is found', () => {
      const camera = new Camera().move(0, 22, 500)
      expect(camera.now).toMatchObject({ step: 'sweep', focal: null })
      camera.move(0, 22, 1500)
      expect(describeSweep(camera.now)).toMatch(/^Turn slowly/)
      expect(degrees(camera.now)).toContain(0)
    })
    test.each([0, 14.8])('needs only a turn, with a declination of %d°', (deg) => {
      const camera = new Camera(chicago, deg).move(0, 22, 500).turn(120)
      expect(off(camera)).toBeLessThan(0.03)
      expect(camera.now.early).toEqual([])
      // Also where it was drawn before that, by a field of view 20% off.
      for (let az = 2; az < 118; az++) {
        expect(degrees(camera.now)).toContain(az)
        expect(Math.abs(treeAltitude(tracedPoints(camera.now), az) - trees(az)), `at ${az}°`).toBeLessThan(1)
      }
    })
    test('is right when the phone turns under a sloping roof as it tilts', () => {
      const camera = new Camera()
      camera.yard = (az) => 15 + 0.3 * turnBetween(az, 0)
      camera.move(0, 10, 1000)
      expect(off(camera.move(8, 21, 4000).move(0, 10, 4000))).toBeLessThan(0.02)
    })
    test('waits while the phone is held still, and never stops the sweep', () => {
      const camera = new Camera().move(0, 22, 60_000)
      expect(camera.now).toMatchObject({ step: 'sweep', focal: null, stuck: false })
      expect(wantsFrames(camera.now)).toBe(true)
      expect(off(camera.turn(120))).toBeLessThan(0.03)
    })
    test('and a line can be finished without it', () => {
      const camera = new Camera().move(0, 22, 500)
      camera.yard = () => 22
      camera.turn(362).send({ type: 'finish', date: DAY })
      expect(camera.now.step).toBe('done')
      for (const { alt } of camera.now.result?.points ?? []) expect(Math.abs(alt - 22)).toBeLessThan(1)
    })
    test('until it is known, a skyline far from the middle is left out', () => {
      const camera = new Camera().move(0, 0, 500)
      camera.yard = () => 22
      expect(degrees(camera.move(0, 0, 1500).now)).toEqual([])
    })
    test('goes on through marking by hand', () => {
      const camera = new Camera().move(0, 22, 500).turn(20).send({ type: 'by-hand' }).move(20, 22, 200).send({ type: 'by-sweep' })
      expect(camera.now.step).toBe('sweep')
      expect(off(camera.turn(120))).toBeLessThan(0.03)
      expect(degrees(camera.now)).toContain(10)
    })
    test('not from a turn that was too fast', () => {
      const camera = new Camera().move(0, 22, 500).turn(100, 25).turn(200)
      expect(degrees(camera.now).filter((az) => az > 20 && az < 80)).toEqual([])
    })
    test('keeps no more than two minutes of pictures for it, and drops nothing they found', () => {
      const camera = new Camera().move(0, 22, 500)
      camera.yard = () => 22
      camera.turn(40)
      // Two minutes of holding still, without playing them out.
      const last = camera.now.early.at(-1)
      if (!last) throw new Error('Nothing kept')
      const still = Array.from({ length: EARLY_FRAMES }, (_, i) => ({ ...last, t: last.t + (i + 1) * 200 }))
      camera.t += (EARLY_FRAMES + 1) * 200
      camera.now = { ...camera.now, early: still }
      camera.move(40, 22, 1000)
      expect(camera.now.early).toHaveLength(EARLY_FRAMES)
      camera.yard = trees
      camera.turn(220)
      expect(camera.now.focal).not.toBeNull()
      expect(degrees(camera.now)).toContain(5)
    })
    test('a message stays for a second before another takes its place', () => {
      const camera = new Camera().move(0, 15, 1500)
      const clear = camera.look
      /** @type {{ t: number, words: string }[]} */
      const said = []
      for (let i = 0; i < 40; i++) {
        camera.look = i % 14 < 7 ? clear : () => ({ rows: new Array(WIDTH).fill(null), sure: 0, why: null })
        camera.move(0, 15, 200)
        const words = describeSweep(camera.now)
        if (words !== said.at(-1)?.words) said.push({ t: camera.t, words })
      }
      expect(said.length).toBeGreaterThan(2)
      said.slice(1).forEach(({ t }, i) => expect(t - (said[i]?.t ?? 0)).toBeGreaterThanOrEqual(1000))
    })
    // On a real phone one jolt was enough, and it was said 13 times in 3 minutes (#214).
    test('one frame in three too fast is not worth a word', () => {
      const camera = sweeping()
      for (let i = 0; i < 12; i++) {
        camera.move(camera.heading + 1, 26, 400).move(camera.heading + 5, 26, 200)
        expect(describeSweep(camera.now)).not.toMatch(/Slow down/)
      }
    })
    test('too fast for over a second is, until it has been slow for half a second', () => {
      const camera = sweeping().turn(10, 25)
      expect(describeSweep(camera.now)).not.toMatch(/Slow down/)
      expect(describeSweep(camera.turn(60, 25).now)).toBe('Slow down.')
      expect(describeSweep(camera.turn(70).now)).not.toMatch(/Slow down/)
    })
    test('a turn at 13° a second is kept', () => {
      const camera = sweeping().turn(100, 13)
      expect(degrees(camera.now)).toEqual(expect.arrayContaining(Array.from({ length: 96 }, (_, i) => i + 2)))
    })
    test('frames count for nothing while the phone lies flat, where the lens is covered', () => {
      const camera = new Camera()
      camera.height = -88
      camera.why = 'dark'
      camera.move(0, -88, 3000)
      expect(camera.now).toMatchObject({ step: 'sweep', measuringSince: null, darks: 0 })
      expect(mustRaise(camera.now)).toBe(true)
    })
  })

  const WHOLE_TURN = 'a turn all the way round gives the yard’s line, with a declination of $deg° (drawn: $drawn)'
  /** @param {{ deg: number, drawn: boolean }} how */
  const wholeTurn = ({ deg, drawn }) => {
    const camera = sweeping(0, deg)
    camera.drawn = drawn
    camera.turn(362)
    expect(traceGaps(camera.now)).toEqual([])
    expect(missingParts(camera.now)).toEqual([])
    expect(describeSweep(camera.now, goesRound(camera.now))).toMatch(/all the way round/)
    camera.send({ type: 'finish', date: DAY })
    const { result } = camera.now
    expect(result?.made).toEqual({ swept: 360, byHand: 0 })
    expect(result?.points.length).toBeLessThan(120)
    for (let az = 0; az < 360; az++) {
      expect(Math.abs(treeAltitude(result?.points ?? [], az) - trees(az)), `at ${az}°`).toBeLessThan(1)
    }
    expect(describeTraced(/** @type {import('./traceSession.js').Traced} */ (result))).toMatch(
      /^Traced 360° of the skyline automatically, and ready to use\./,
    )
  }
  test.each([
    { deg: 0, drawn: false },
    { deg: -4, drawn: false },
  ])(WHOLE_TURN, wholeTurn)
  // This one draws 226 pictures and finds the skyline in each, about 2 s of work. That has taken
  // nearly 5 s, the usual limit, while the pre-push hook's type check and build run beside it.
  test.each([{ deg: 14.8, drawn: true }])(WHOLE_TURN, wholeTurn, 20_000)

  test('the matrix is turned to true north by the same amount as the heading', () => {
    const camera = new Camera(seattle).move(70, 20, 500)
    const { matrix } = camera.now.recent.at(-1) ?? {}
    expect(declination(seattle, DAY).deg).toBeGreaterThan(14)
    const expected = turnMatrix(rotationMatrix(0, 110, 0), 70)
    matrix?.forEach((v, i) => expect(v).toBeCloseTo(expected[i] ?? NaN, 6))
  })

  test('frames taken turning at 25° a second add nothing, and it says to slow down', () => {
    const camera = sweeping()
    const { found } = camera.now
    camera.turn(100, 25)
    // The first may come before the turn has shown.
    expect(degrees(camera.now).filter((az) => az > 20 && az < 340)).toEqual([])
    expect(found).toHaveLength(360)
    expect(describeSweep(camera.now)).toBe('Slow down.')
    expect(degrees(camera.turn(120).now)).toContain(118)
  })

  test('a frame with no reading near it is not used', () => {
    const camera = sweeping()
    const { found } = camera.now
    camera.t += 700
    expect(camera.frame().now.found).toBe(found)
    camera.send({ type: 'aim', aim: null })
    expect(camera.frame().now).toMatchObject({ step: 'find-north', resume: 'sweep' })
  })

  test('a line drawn from directions stays when a frame is no use', () => {
    const later = sweeping()
    later.why = 'glare'
    expect(later.move(1, 26, 400).now.look?.aims).toHaveLength(WIDTH)
  })

  test('glare adds nothing and says why', () => {
    const camera = sweeping()
    const { found } = camera.now
    camera.why = 'glare'
    expect(camera.turn(20).now.found).toBe(found)
    expect(describeSweep(camera.now)).toBe('Keep the sun out of the picture.')
  })

  test('two dark frames change nothing, and three go to marking by hand, with a way back', () => {
    const camera = sweeping().turn(40)
    const { found } = camera.now
    camera.why = 'dark'
    camera.move(41, 26, 400)
    expect(camera.now).toMatchObject({ step: 'sweep', darks: 2 })
    camera.move(41, 26, 200)
    expect(camera.now.step).toBe('mark')
    expect(camera.now.found).toBe(found)
    expect(camera.now.notice).toBe('Too dark to find the skyline. Mark the treetops yourself.')
    expect(camera.send({ type: 'by-sweep' }).now.step).toBe('sweep')
  })

  test('says which way to tilt when the skyline is out of the picture', () => {
    const camera = sweeping()
    expect(describeSweep(camera.move(0, 70, 5000).now)).toMatch(/Tilt down/)
    expect(describeSweep(camera.move(0, -30, 11_000).now)).toMatch(/Tilt up/)
  })

  test('what must change now is said in a few words, and nothing else is', () => {
    const camera = sweeping()
    expect(describeUrgent(camera.now)).toBe('')
    expect(describeUrgent(camera.move(0, 70, 5000).now)).toBe('Tilt down to the treetops.')
    expect(describeUrgent(camera.move(0, -30, 11_000).now)).toBe('Tilt up to the treetops.')
    expect(describeUrgent(camera.send({ type: 'pause' }).now)).toBe('')
    const fast = sweeping().turn(60, 25)
    expect(describeUrgent(fast.now)).toBe('Slow down.')
    expect(describeUrgent({ ...fast.now, told: 'unclear' })).toBe('')
    expect(describeUrgent({ ...fast.now, tripod: beginTripod() })).toBe('')
  })

  test('a mark at 120° takes the place of what was found from 119° to 121°, and nothing else', () => {
    // Held for two pictures, since the last one of a turn is from just before it ends.
    const camera = sweeping(100).turn(140).move(140, 26, 400)
    const before = howMade(camera.now).swept
    camera.turn(120).move(120, 40, 2000).move(120, 40, 400)
    const swept = howMade(camera.now).swept
    expect(swept).toBe(before)
    camera.send({ type: 'mark' })
    expect(howMade(camera.now)).toEqual({ swept: swept - 3, byHand: 1 })
    const points = tracedPoints(camera.now)
    expect(treeAltitude(points, 120)).toBeCloseTo(40, 6)
    for (const az of [118, 122]) expect(Math.abs(treeAltitude(points, az) - trees(az))).toBeLessThan(1)
    // Sweeping over it again leaves the mark in place.
    camera.move(120, 26, 2000).turn(110).turn(130)
    expect(treeAltitude(tracedPoints(camera.now), 120)).toBeCloseTo(40, 6)
    expect(howMade(camera.send({ type: 'undo' }).now).swept).toBeGreaterThanOrEqual(swept)
  })

  test('two marks made while it runs leave what was found between them', () => {
    const camera = sweeping(100).turn(140).turn(110).move(110, 26, 400).send({ type: 'mark' })
    camera.turn(125).move(125, 26, 400).send({ type: 'mark' })
    expect(howMade(camera.now).swept).toBeGreaterThan(30)
    expect(unmarked(camera.now, 117)).toBe(true)
  })
  const unmarked = (/** @type {TraceSession} */ session, /** @type {number} */ az) =>
    Math.abs(treeAltitude(tracedPoints(session), az) - trees(az)) < 1

  test('Pause adds nothing until Resume, and marks made in it draw over the whole stretch', () => {
    const camera = sweeping(100).turn(140).send({ type: 'pause' })
    const { found } = camera.now
    expect(wantsFrames(camera.now)).toBe(false)
    camera.turn(150).turn(130)
    expect(camera.now.found).toBe(found)
    for (const [heading, height] of [[130, 50], [115, 50]]) {
      camera.turn(heading ?? 0).move(heading ?? 0, height ?? 0, 3000).move(heading ?? 0, height ?? 0, 400).send({ type: 'mark' })
    }
    for (const az of [116, 120, 125, 129]) expect(treeAltitude(tracedPoints(camera.now), az)).toBeCloseTo(50, 6)
    expect(unmarked(camera.now, 113)).toBe(true)
    camera.send({ type: 'resume' }).move(115, 26, 3000).turn(150)
    expect(camera.now.found).not.toBe(found)
    expect(treeAltitude(tracedPoints(camera.now), 122)).toBeCloseTo(50, 6)
    camera.send({ type: 'finish', date: DAY }).send({ type: 'finish-anyway', date: DAY })
    expect(describeTraced(/** @type {import('./traceSession.js').Traced} */ (camera.now.result))).toMatch(/automatically, 2 points by hand,/)
  })

  test('a pause outlasts leaving the app', () => {
    const camera = sweeping().send({ type: 'pause' }).send({ type: 'aim', aim: null })
    expect(camera.now.step).toBe('find-north')
    expect(camera.move(5, 26, 1000).now).toMatchObject({ step: 'sweep', paused: true, focal: expect.any(Number) })
  })

  test('small gaps all round don’t pass for a whole turn', () => {
    const camera = sweeping().turn(362)
    const found = camera.now.found.map((samples, az) => (az % 8 < 5 ? samples : []))
    const session = { ...camera.now, found }
    expect(traceGaps(session)).toEqual([])
    expect(goesRound(session)).toBe('partly')
    expect(describeSweep(session, goesRound(session))).toMatch(/hatched parts/)
    expect(goesRound(sweeping().turn(90).now)).toBe('')
  })

  test('finishing half way round names the other half, and Keep going goes on sweeping', () => {
    // Held for two pictures, since the last one of a turn is from just before it ends.
    const camera = sweeping().turn(180).move(180, 26, 400).send({ type: 'finish', date: DAY })
    expect(camera.now.step).toBe('gaps')
    const [gap, ...others] = traceGaps(camera.now)
    expect(others).toEqual([])
    expect(Math.abs(turnBetween(gap?.from ?? 0, 185))).toBeLessThan(3)
    expect(Math.abs(turnBetween(gap?.to ?? 0, 355))).toBeLessThan(3)
    expect(camera.send({ type: 'keep-going' }).now.step).toBe('sweep')
  })

  test('a level skyline has no gaps, though the line it saves has few points', () => {
    const camera = new Camera()
    camera.yard = () => 20
    camera.measure().turn(362)
    expect(traceGaps(camera.now)).toEqual([])
    expect(canFinish(camera.now)).toBe(true)
    camera.send({ type: 'finish', date: DAY })
    expect(camera.now.step).toBe('done')
    expect(camera.now.result?.points.length).toBeLessThan(5)
  })
})
