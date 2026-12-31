import { describe, expect, test } from 'vitest'
import { PICTURE_AGE_MS, READINGS_A_PICTURE, READING_MS, poseAt } from './fixtures/latePictures.js'
import { treeAltitude } from './horizon.js'
import { frameMatrix, pixelAim } from './sweep.js'
import { rotationMatrix, turnBetween, wrap360 } from './trace.js'
import { beginTrace, cutOff, describeTraced, howMade, measureProgress, missingParts, traceStep, tracedPoints, wholeLine } from './traceSession.js'
import { describeCutOff, tripodGuide, turnWanted } from './tripod.js'

/** @typedef {import('./traceSession.js').TraceEvent} TraceEvent */
/** @typedef {import('./trace.js').Matrix} Matrix */

const RAD = Math.PI / 180
const chicago = { name: 'Chicago', lat: 41.9, lon: -87.6, elevM: 180, tz: 'America/Chicago' }
/** The sun is up and the moon is far below the horizon, so there is nothing to check north on. */
const DAY = new Date('2027-06-21T16:00:00Z')

const [WIDTH, HEIGHT] = [48, 160]
/** For a frame that sees 60° from top to bottom. */
const FOCAL = HEIGHT / 2 / Math.tan(30 * RAD)
/** Made-up trees, from 8° to 32°. */
const trees = (/** @type {number} */ az) => 20 + 9 * Math.sin(2 * az * RAD) + 3 * Math.cos(5 * az * RAD)

/** @param {Matrix} m @param {number} deg  clockwise as you look at the screen */
function rolled([m0, m1, m2, m3, m4, m5, m6, m7, m8], deg) {
  const [c, s] = [Math.cos(deg * RAD), Math.sin(deg * RAD)]
  return /** @type {Matrix} */ ([
    m0 * c - m1 * s, m1 * c + m0 * s, m2,
    m3 * c - m4 * s, m4 * c + m3 * s, m5,
    m6 * c - m7 * s, m7 * c + m6 * s, m8,
  ])
}

/** A phone on a tripod, in a made-up yard. Directions are true, and the compass may drift from them. */
class Rig {
  t = 0
  heading = 0
  tilt = 10
  /** How it leans, and how it is clamped: 0 upright, 90 on its right side. */
  lean = 0
  clamp = 0
  /** @type {(az: number) => number} */
  yard = trees
  /** What the compass is out by at a time, in degrees. @type {(t: number) => number} */
  drift = () => 0
  /** @type {'known' | 'hold-flat'} */
  north = 'known'
  /** @type {'dark' | null} */
  why = null
  /** Its latest readings, oldest first. @type {import('./fixtures/latePictures.js').Pose[]} */
  poses = []
  /** @param {number} [declination] */
  constructor(declination = 0) {
    this.now = { ...beginTrace(chicago, DAY), declination }
    this.send({ type: 'start', tripod: true })
  }
  /** @param {TraceEvent} event */
  send(event) {
    this.now = traceStep(this.now, event)
    return this
  }
  /** @param {number} heading @param {number} tilt */
  pose(heading, tilt) {
    return rolled(rotationMatrix(-heading, 90 + tilt, 0), this.lean + this.clamp)
  }
  read() {
    const { declination } = this.now
    const out = this.drift(this.t) - declination
    this.send({
      type: 'aim',
      aim: {
        t: this.t,
        heading: this.north === 'known' ? wrap360(this.heading + out) : null,
        height: this.tilt,
        matrix: this.pose(this.heading + out, this.tilt),
        north: this.north,
      },
    })
    this.poses = [...this.poses.slice(-READINGS_A_PICTURE), { t: this.t, heading: this.heading, height: this.tilt }]
  }
  frame() {
    // Upright for the screen, however the phone is clamped.
    const angle = wrap360(-this.clamp)
    const { heading, height } = poseAt(this.poses, this.t - PICTURE_AGE_MS)
    const matrix = frameMatrix(this.pose(heading, height), angle)
    const rows = Array.from({ length: WIDTH }, (_, x) => {
      const isGround = (/** @type {number} */ y) => {
        const aim = pixelAim(matrix, FOCAL, x + 0.5, y, WIDTH, HEIGHT)
        return aim.height < this.yard(aim.heading ?? 0)
      }
      if (this.why) return null
      let [low, high] = [0, HEIGHT]
      while (high - low > 0.01) {
        const y = (low + high) / 2
        if (isGround(y)) high = y
        else low = y
      }
      return high < 0.02 ? 0 : low > HEIGHT - 0.02 ? HEIGHT : high
    })
    this.send({ type: 'frame', frame: { t: this.t, width: WIDTH, height: HEIGHT, angle, skyline: { rows, sure: 1, why: this.why } } })
  }
  /** Move there, with 60 readings a second and a frame every 200 ms. @param {number} heading @param {number} tilt @param {number} ms */
  move(heading, tilt, ms) {
    const [t0, h0, e0] = [this.t, this.heading, this.tilt]
    const steps = Math.round(ms / READING_MS)
    for (let i = 1; i <= steps; i++) {
      this.t = t0 + i * READING_MS
      this.heading = h0 + ((heading - h0) * i) / steps
      this.tilt = e0 + ((tilt - e0) * i) / steps
      this.read()
      if (i % READINGS_A_PICTURE === 0) this.frame()
    }
    return this
  }
  /** @param {number} [ms] */
  hold(ms = 1500) {
    return this.move(this.heading, this.tilt, ms)
  }
  /** @param {number} to  @param {number} [rate]  degrees a second */
  turn(to, rate = 8) {
    return this.move(to, this.tilt, (Math.abs(to - this.heading) / rate) * 1000)
  }
  next() {
    return this.send({ type: 'next' })
  }
  close() {
    return this.send({ type: 'close', date: DAY })
  }
  get guide() {
    return tripodGuide(this.now)
  }
  /** Through every step to the start of the sweep, looking north at that tilt. @param {number} [tilt] */
  setUp(tilt = 18) {
    this.hold().next().hold(800).turn(90, 20).hold(800).next()
    return this.move(90, 10, 500).move(90, 27, 4000).move(90, tilt, 2000).hold(400).next().turn(0, 20).hold().next()
  }
}

/** The most the line is off, and where. @param {import('./horizon.js').HorizonPoint[]} line */
function worst(line, yard = trees) {
  const off = Array.from({ length: 360 }, (_, az) => ({ az, off: Math.abs(treeAltitude(line, az) - yard(az)) }))
  return off.sort((a, b) => b.off - a.off)[0] ?? { az: 0, off: NaN }
}

test('goes from north to a saved line, one step at a time', () => {
  const rig = new Rig()
  expect(rig.now.step).toBe('find-north')
  expect(rig.hold(200).now.step).toBe('clamp')
  expect(rig.guide).toMatchObject({ title: 'Clamp the phone', next: 'Clamped' })
  expect(rig.next().now.step).toBe('level')
  rig.hold(800).turn(90, 20).hold(800)
  expect(rig.next().now.step).toBe('tilt')
  rig.move(90, 10, 500).move(90, 27, 4000).move(90, 18, 2000).hold(400)
  expect(rig.guide).toMatchObject({ title: 'Lock the tilt here', ready: true, next: 'Locked' })
  expect(rig.next().now.step).toBe('point-north')
  rig.turn(0, 20).hold()
  expect(rig.guide).toMatchObject({ figure: 'Pointing north', ready: true, next: 'Start sweep' })
  expect(rig.next().now.step).toBe('sweep')
  rig.turn(300)
  expect(rig.now.step).toBe('sweep')
  rig.turn(360)
  expect(rig.now.step).toBe('close')
  expect(rig.guide).toMatchObject({ title: 'Stop on your spot', next: 'On the spot' })
  rig.hold().close()
  expect(rig.now).toMatchObject({ step: 'done', result: { compassNorth: true, made: { swept: 360, byHand: 0 } } })
  expect(rig.now.result).not.toHaveProperty('drift')
  expect(worst(rig.now.result?.points ?? []).off).toBeLessThan(1)
})

test('in the hand nothing changes, and the tripod’s own events do nothing', () => {
  let session = traceStep(beginTrace(chicago, DAY), { type: 'start' })
  expect(session).toMatchObject({ step: 'find-north', resume: 'sweep', tripod: null })
  session = traceStep(session, { type: 'aim', aim: { t: 1, heading: 0, height: 10, north: 'known' } })
  for (const event of /** @type {TraceEvent[]} */ ([{ type: 'next' }, { type: 'close', date: DAY }, { type: 'keep-drift', date: DAY }, { type: 'next-round' }, { type: 'trace-again' }, { type: 'start-over' }])) {
    expect(traceStep(session, event), event.type).toBe(session)
  }
})

describe('leveling', () => {
  const leveling = (lean = 0, clamp = 0) => {
    const rig = new Rig()
    Object.assign(rig, { lean, clamp })
    return rig.hold().next().hold(800)
  }
  test('a lean of half a degree passes at two headings 90° apart, not at one', () => {
    const rig = leveling(0.5)
    expect(rig.guide).toMatchObject({ figure: 'Level', title: 'Turn the head 90°', ready: false, next: 'Go on anyway' })
    rig.turn(40, 20).hold(800)
    expect(rig.guide.ready).toBe(false)
    rig.turn(90, 20).hold(800)
    expect(rig.guide).toMatchObject({ title: 'It stays level', ready: true, next: 'Next' })
  })
  test.each([90, -90])('so does one clamped on its side, at a roll of %d°', (clamp) => {
    expect(leveling(0.5, clamp).turn(-90, 20).hold(800).guide.ready).toBe(true)
  })
  test('says how far it leans and which way, and what to move', () => {
    const rig = leveling(3)
    expect(rig.guide).toMatchObject({ figure: 'Leans 3.0° right', title: 'Straighten the phone' })
    rig.lean = 0
    rig.hold(800)
    rig.lean = -2.5
    rig.turn(90, 20).hold(800)
    expect(rig.guide).toMatchObject({ figure: 'Leans 2.5° left', title: 'Now level the legs' })
  })
  test('passing through level isn’t being level', () => {
    const rig = leveling(4)
    for (let lean = 4; lean >= -4; lean -= 0.5) {
      rig.lean = lean
      rig.hold(50)
    }
    expect(rig.now.tripod?.levels).toEqual([])
  })
  test('a tripod that won’t level can go on', () => {
    expect(leveling(6).next().now.step).toBe('tilt')
  })
})

describe('setting the tilt', () => {
  const tilting = () => new Rig().hold().next().next().move(45, 20, 3000).hold(800)
  test('measures the picture over 15°, and only then can go on', () => {
    const rig = tilting().move(45, 30, 2000)
    expect(rig.now.focal).toBeNull()
    expect(rig.guide).toMatchObject({ title: 'Face your tallest trees', next: '' })
    expect(rig.next().now.step).toBe('tilt')
    expect(measureProgress(rig.now)).toBeGreaterThan(0.5)
    rig.move(45, 36, 2000)
    expect(rig.now.step).toBe('tilt')
    expect(Math.abs((rig.now.focal ?? 0) / FOCAL - 1)).toBeLessThan(0.01)
  })
  test('turning to other trees starts the measuring again, so two of them are never mixed', () => {
    const rig = tilting().move(45, 30, 2000).turn(90)
    expect(measureProgress(rig.now)).toBeLessThan(0.1)
  })
  test('turning onto a slope of trees just before the tilt doesn’t put the field of view out', () => {
    const rig = new Rig().hold().next().next()
    // As steep as the made-up yard this went wrong in.
    rig.yard = (az) => 20 - 0.6 * (az - 90)
    rig.heading = 84
    rig.tilt = 12
    rig.hold(500).move(90, 12, 2000).move(90, 30, 5000)
    expect(rig.now.focal).not.toBeNull()
    expect(Math.abs((rig.now.focal ?? 0) / FOCAL - 1)).toBeLessThan(0.015)
  })
  test('says which way to tilt until the treetops have sky over them', () => {
    const rig = tilting().move(45, 36, 4000)
    rig.yard = () => 40
    rig.move(45, 12, 3000)
    expect(rig.guide).toMatchObject({ title: 'Tilt up a little', ready: false })
    rig.move(45, 7, 2000)
    expect(rig.guide.title).toBe('Tilt up to the treetops')
    rig.move(45, 20, 3000).hold(400)
    expect(rig.guide.title).toBe('Lock the tilt here')
    // The top of the picture would then be 25° over them, and its bottom edge 10° high.
    rig.yard = () => 45
    rig.move(45, 40, 4000).hold(400)
    expect(rig.guide.title).toBe('Tilt down a little')
  })
  test('marking by hand needs no tilt, and still points north first', () => {
    const rig = tilting().send({ type: 'by-hand' })
    expect(rig.now.step).toBe('point-north')
    expect(rig.turn(0).hold().next().now.step).toBe('mark')
  })
  test('so does the dark', () => {
    const rig = tilting()
    rig.why = 'dark'
    expect(rig.hold(1000).now).toMatchObject({ step: 'point-north', notice: expect.stringContaining('Too dark') })
  })
})

describe('pointing north', () => {
  const pointing = (declination = 0) => new Rig(declination).hold().next().next().send({ type: 'by-hand' })
  test('a compass at 4° is north where it reads 4° too much, and 41° is 37° too far right', () => {
    const rig = pointing(-4)
    rig.heading = 0
    rig.hold()
    expect(rig.now.recent.at(-1)?.heading).toBeCloseTo(0, 6)
    expect(rig.guide.figure).toBe('Pointing north')
    rig.heading = 37
    rig.hold()
    expect(rig.guide).toMatchObject({ figure: 'Turn left 37°', ready: false, next: 'Start anyway' })
    expect(turnWanted(rig.now)).toBeCloseTo(-37, 6)
  })
  test('passing north isn’t pointing at it', () => {
    const rig = pointing()
    rig.heading = 350
    expect(rig.move(360, 10, 1000).guide.ready).toBe(false)
    expect(rig.hold().guide.ready).toBe(true)
  })
  test('starts from anywhere, and closes there', () => {
    const rig = pointing()
    rig.heading = 200
    expect(rig.hold().next().now).toMatchObject({ step: 'mark', tripod: { start: { heading: expect.closeTo(200, 6) } } })
    expect(rig.turn(550).now.step).toBe('close')
  })
})

describe('closing the sweep', () => {
  /** A whole sweep, with the compass moving evenly to be `total` out by the time it is closed. */
  const swept = (/** @type {number} */ total, declination = 0, clamp = 0, way = 1) => {
    const rig = new Rig(declination)
    rig.clamp = clamp
    rig.setUp()
    const [from, ms] = [rig.t, 45_000 + 1500]
    rig.drift = (t) => total * Math.min(1, Math.max(0, (t - from) / ms))
    return rig.turn(360 * way).hold()
  }
  test('half a degree is left alone, and not mentioned', () => {
    const rig = swept(0.5).close()
    expect(rig.now.result?.drift).toBeUndefined()
    expect(describeTraced(/** @type {import('./traceSession.js').Traced} */ (rig.now.result))).not.toMatch(/drifted/)
  })
  test.each([
    { total: 4, declination: 0, clamp: 0, way: 1 },
    { total: 6, declination: -4, clamp: 90, way: 1 },
    { total: -9, declination: 14.8, clamp: -90, way: 1 },
    { total: 6, declination: 0, clamp: 0, way: -1 },
  ])('$total° comes out of the whole line, with a declination of $declination° and clamped at $clamp°, turning $way', (how) => {
    const rig = swept(how.total, how.declination, how.clamp, how.way)
    expect(rig.now.step).toBe('close')
    // Half way round the raw line is half of it out.
    expect(worst(wholeLine(rig.now)).off).toBeGreaterThan(Math.abs(how.total) / 6)
    rig.close()
    expect(missingParts(rig.now)).toEqual([])
    const { off, az } = worst(rig.now.result?.points ?? [])
    expect(off, `at ${az}°`).toBeLessThan(0.75)
    // Read as the mean of the last second, so a little less.
    expect(rig.now.result?.drift).toBeCloseTo(how.total, 0)
    expect(describeTraced(/** @type {import('./traceSession.js').Traced} */ (rig.now.result))).toContain(
      `The compass drifted ${Math.abs(how.total)}° during the sweep. It has been spread back over the turn.`,
    )
  })
  test('a mark half way through moves by half of it', () => {
    const rig = new Rig().setUp()
    const from = rig.t
    rig.drift = (t) => (6 * (t - from)) / 47_000
    rig.turn(180).hold(1000).send({ type: 'mark' }).turn(360).hold(1000).close()
    expect(rig.now.marks[0]?.az).toBeCloseTo(180, 0)
    expect(howMade(rig.now)).toMatchObject({ byHand: 1 })
  })
  test('14° asks first. Kept, it is left in', () => {
    const rig = swept(14)
    const line = wholeLine(rig.now)
    rig.close()
    expect(rig.now).toMatchObject({ step: 'close', result: null, tripod: { moved: expect.closeTo(14, 0) } })
    expect(rig.hold().now.found).toBe(rig.now.found)
    rig.send({ type: 'keep-drift', date: DAY })
    expect(rig.now.step).toBe('done')
    expect(rig.now.result?.drift).toBeUndefined()
    expect(worst(rig.now.result?.points ?? [], (az) => treeAltitude(line, az)).off).toBeLessThan(0.3)
  })
  test('or traced again from the same tilt, pointed anew', () => {
    const rig = swept(14).close().send({ type: 'trace-again' })
    expect(rig.now).toMatchObject({ step: 'point-north', marks: [], focal: expect.any(Number), tripod: { start: null, moved: null } })
    expect(wholeLine(rig.now)).toEqual([])
  })
  test('a phone that finds north lying flat must do that again first', () => {
    const rig = new Rig()
    rig.north = 'hold-flat'
    rig.tilt = -88
    expect(rig.hold().now.step).toBe('find-north')
    rig.north = 'known'
    rig.hold(100)
    rig.tilt = 10
    rig.setUp()
    const from = rig.t
    rig.drift = (t) => ((t - from) * 14) / 46_500
    rig.turn(360).hold().close().send({ type: 'trace-again' })
    expect(rig.hold(5000).now).toMatchObject({ step: 'find-north', tripod: { relearn: true }, focal: null })
    rig.tilt = -88
    expect(rig.hold(1000).now.step).toBe('find-north')
    expect(rig.hold(1500).now.step).toBe('clamp')
  })
  test('Not yet goes on, and it asks again back at the spot', () => {
    const rig = swept(0).send({ type: 'keep-going' })
    expect(rig.hold().now.step).toBe('sweep')
    expect(rig.turn(280).now.step).toBe('sweep')
    expect(rig.turn(360).now.step).toBe('close')
  })
})

describe('trees out of the picture', () => {
  /** Trees that rise to 60° around 60°. At a tilt of 18° the picture ends at 48°. */
  const tall = (/** @type {number} */ az) => trees(az) + 32 * Math.exp(-((turnBetween(az, 60) / 14) ** 2))
  const first = (/** @type {(az: number) => number} */ yard = tall) => {
    const rig = new Rig()
    rig.yard = yard
    return rig.setUp()
  }
  test('those above are named, and the line isn’t saved without asking', () => {
    const rig = first().turn(360).hold().close()
    expect(rig.now.step).toBe('cut-off')
    const cut = cutOff(rig.now)
    expect(cut?.side).toBe('above')
    expect(Math.abs((cut?.az ?? 0) - 60)).toBeLessThan(4)
    expect(describeCutOff({ side: 'above', az: 62 })).toEqual([
      'Some trees are above the picture, around 62° (northeast).',
      'Tilt up and go round again.',
    ])
    expect(rig.send({ type: 'finish-anyway', date: DAY }).now.step).toBe('done')
  })
  test('Finish asks too', () => {
    expect(first().turn(200).send({ type: 'finish', date: DAY }).now.step).toBe('cut-off')
  })
  test('low ones are named when nothing is above', () => {
    const rig = new Rig()
    rig.yard = (az) => (az > 100 && az < 130 ? 1 : 45)
    rig.setUp(40).turn(360).hold().close()
    expect(cutOff(rig.now)?.side).toBe('below')
  })
  test('a stretch across north is one stretch', () => {
    const rig = new Rig()
    rig.yard = (az) => trees(az) + 40 * Math.exp(-((turnBetween(az, 2) / 14) ** 2))
    rig.setUp().turn(360).hold().close()
    expect(Math.abs(turnBetween(cutOff(rig.now)?.az ?? 90, 2))).toBeLessThan(5)
  })
  test('a second round at a higher tilt adds them, keeps the rest, and takes out each round’s own drift', () => {
    const rig = first()
    const from = rig.t
    // It drifts all the while, through the change of tilt too.
    rig.drift = (t) => ((t - from) * 5) / 46_500
    rig.turn(360).hold().close()
    const before = wholeLine(rig.now)
    rig.send({ type: 'next-round' })
    expect(rig.now).toMatchObject({ step: 'tilt', focal: expect.any(Number) })
    expect(rig.hold(300).guide).toMatchObject({ title: 'Unlock the head and turn' })
    rig.turn(420, 20).move(420, 40, 3000).hold(400)
    expect(rig.guide.title).toBe('Lock the tilt here')
    rig.next()
    // Back to the spot itself, not to where the compass now says it is.
    rig.turn(360, 20).hold()
    expect(rig.guide.next).toBe('Start sweep')
    rig.next().turn(720).hold()
    expect(rig.now.step).toBe('close')
    rig.close()
    expect(rig.now.step).toBe('done')
    const line = rig.now.result?.points ?? []
    expect(worst(line, tall)).toMatchObject({ off: expect.closeTo(0, 0) })
    expect(worst(line, tall).off).toBeLessThan(1)
    // Every direction the first round had is still there.
    expect(before.length).toBeGreaterThan(320)
    expect(howMade(rig.now).swept).toBe(360)
    expect(tracedPoints(rig.now).length).toBeGreaterThan(10)
  })
})

describe('losing north on the tripod', () => {
  test('a phone that must lie flat is offered a new start, and nothing is guessed', () => {
    const rig = new Rig().setUp().turn(100).send({ type: 'aim', aim: null })
    expect(rig.now).toMatchObject({ step: 'find-north', resume: 'sweep', tripod: { lost: false } })
    rig.north = 'hold-flat'
    expect(rig.hold(200).now).toMatchObject({ step: 'find-north', tripod: { lost: true } })
    // Found again some other way, it may be another north.
    rig.north = 'known'
    expect(rig.hold(500).now.step).toBe('find-north')
    rig.send({ type: 'start-over' })
    expect(wholeLine(rig.now)).toEqual([])
    expect(rig.hold(200).now.step).toBe('clamp')
  })
  test('what it has can still be finished', () => {
    const rig = new Rig().setUp().turn(100).send({ type: 'aim', aim: null })
    rig.north = 'hold-flat'
    rig.hold(200).send({ type: 'finish', date: DAY })
    expect(rig.now.step).toBe('gaps')
  })
  test('one with a compass of its own goes on where it was, and closes as before', () => {
    const rig = new Rig().setUp().turn(100).send({ type: 'aim', aim: null }).hold(200)
    expect(rig.now.step).toBe('sweep')
    expect(rig.turn(360).hold().close().now.step).toBe('done')
  })
})
