import { describe, expect, test } from 'vitest'
import { pixelAim } from './sweep.js'
import { rotationMatrix, wrap360 } from './trace.js'
import { beginTrace, traceStep, tracedPoints } from './traceSession.js'
import {
  MAX_BYTES,
  MAX_MS,
  isFull,
  logEvent,
  logTime,
  readRecording,
  recordingNames,
  replay,
  sizeText,
  startLog,
  timeText,
  writeRecording,
} from './traceRecording.js'

/** @typedef {import('./traceSession.js').TraceEvent} TraceEvent */

/** Made up, with numbers that nothing else in a recording would hold. */
const site = { name: 'Made-up ridge', lat: 47.6173, lon: -122.3391, elevM: 1237.5, tz: 'America/Los_Angeles' }
/** The sun is up and the moon is down, so a trace ends without a check of north. */
const DAY = new Date('2027-06-21T16:00:00Z')
/** Dark, with stars up. */
const NIGHT = new Date('2027-01-08T06:00:00Z')
const [WIDTH, HEIGHT, FOCAL] = [60, 80, 70]
const trees = (/** @type {number} */ az) => 15 + 5 * Math.sin((3 * az * Math.PI) / 180)

/** A trace of a made-up yard, recorded as it goes. */
class Recorded {
  t = 1000
  heading = 0
  height = 15
  constructor(date = DAY) {
    this.now = beginTrace(site, date)
    this.log = startLog({ app: '0.0.0', browser: 'made up', date, clock: this.t, declination: this.now.declination })
  }
  /** @param {TraceEvent} event */
  send(event) {
    const was = this.now
    this.now = traceStep(was, event)
    logEvent(this.log, this.t, event, was, this.now)
    return this
  }
  /** Move there, with a reading every 50 ms and a frame every 200. @param {number} heading @param {number} height @param {number} ms */
  move(heading, height, ms) {
    const [h0, e0] = [this.heading, this.height]
    const steps = Math.round(ms / 50)
    for (let i = 1; i <= steps; i++) {
      this.t += 50
      this.heading = h0 + ((heading - h0) * i) / steps
      this.height = e0 + ((height - e0) * i) / steps
      const magnetic = wrap360(this.heading - this.now.declination)
      const matrix = rotationMatrix(-magnetic, 90 + this.height, 0)
      this.send({ type: 'aim', aim: { t: this.t, heading: magnetic, height: this.height, matrix, north: 'known' } })
      if (i % 4 === 0) this.send({ type: 'frame', frame: { t: this.t, width: WIDTH, height: HEIGHT, angle: 0, skyline: this.look() } })
    }
    return this
  }
  look() {
    const matrix = rotationMatrix(-this.heading, 90 + this.height, 0)
    const rows = Array.from({ length: WIDTH }, (_, x) => {
      let [low, high] = [0, HEIGHT]
      while (high - low > 0.05) {
        const y = (low + high) / 2
        const aim = pixelAim(matrix, FOCAL, x + 0.5, y, WIDTH, HEIGHT)
        if (aim.height < trees(aim.heading ?? 0)) high = y
        else low = y
      }
      return high
    })
    return { rows, sure: 1, why: null }
  }
  /** As it is after being saved to a file and read back. */
  read() {
    return readRecording(writeRecording(this.log))
  }
}

const swept = (date = DAY) => new Recorded(date).send({ type: 'start' }).move(0, 15, 500).move(0, 26, 3000).move(0, 15, 3000).move(0, 26, 3000).move(0, 15, 1500)

describe('a recording run again gives the same line', () => {
  test('for a whole sweep', () => {
    const trace = swept().move(362, 15, 46_000).send({ type: 'finish', date: DAY })
    expect(trace.now.result?.made?.swept).toBe(360)
    const again = replay(trace.read())
    expect(tracedPoints(again)).toEqual(trace.now.result?.points)
  })

  test('with marks, one taken back, a pause, and the app left and returned to', () => {
    const trace = swept()
      .move(60, 15, 8000)
      .send({ type: 'pause' })
      .move(70, 30, 2000).move(70, 30, 1000).send({ type: 'mark' })
      .move(90, 28, 2000).move(90, 28, 1000).send({ type: 'mark' })
      .move(95, 40, 2000).move(95, 40, 1000).send({ type: 'mark' })
      .send({ type: 'undo' })
      .send({ type: 'aim', aim: null })
    trace.t += 60_000
    trace.move(95, 15, 1000).send({ type: 'resume' }).move(180, 15, 11_000)
    trace.send({ type: 'finish', date: DAY }).send({ type: 'finish-anyway', date: DAY })
    expect(trace.now.step).toBe('done')
    expect(trace.now.marks).toHaveLength(2)
    const again = replay(trace.read())
    expect(again.marks).toEqual(trace.now.marks)
    expect(tracedPoints(again)).toEqual(trace.now.result?.points)
  })

  test('on a tripod, for as far as it got', () => {
    const trace = new Recorded().send({ type: 'start', tripod: true }).move(0, 15, 500)
    trace.send({ type: 'next' }).move(90, 15, 6000).send({ type: 'next' })
    expect(trace.now.step).toBe('tilt')
    trace.move(90, 6, 2000).move(90, 30, 6000).move(90, 15, 3000).send({ type: 'next' })
    expect(trace.now.step).toBe('point-north')
    trace.move(0, 15, 9000).move(0, 15, 1000).send({ type: 'next' }).move(200, 15, 25_000)
    expect(trace.now.step).toBe('sweep')
    const again = replay(trace.read())
    expect(again.step).toBe('sweep')
    expect(again.tripod).toEqual(trace.now.tripod)
    expect(tracedPoints(again).length).toBeGreaterThan(10)
    expect(tracedPoints(again)).toEqual(tracedPoints(trace.now))
  })
})

describe('what is kept out (D-49)', () => {
  const trace = swept(NIGHT).move(362, 15, 46_000).send({ type: 'finish', date: NIGHT })
  const before = trace.log.events.length

  test('the site: neither its name nor any of its numbers', () => {
    const text = writeRecording(trace.log)
    for (const secret of [site.name, '47.6173', '122.3391', '1237.5', site.tz]) expect(text).not.toContain(secret)
  })
  test('the check on the moon or a star, whose direction and time would give the site away', () => {
    expect(trace.now.step).toBe('check-north')
    trace.move(200, 40, 1000).send({ type: 'choose', id: 'a-star' })
    expect(trace.log.events).toHaveLength(before)
    expect(trace.log.ended).toBe('finished')
    // And a replay goes no further, wherever its stand-in site is.
    expect(tracedPoints(replay(trace.read()))).toEqual(tracedPoints(trace.now))
  })
})

describe('the log', () => {
  test('notes each change of step, and why frames were turned down, once', () => {
    const { states } = swept().log
    expect(states.map(({ step }) => step)).toEqual(expect.arrayContaining(['find-north', 'sweep']))
    expect(states.at(-1)?.focal).toBeGreaterThan(0)
    states.forEach((state, i) => i && expect({ ...state, at: 0 }).not.toEqual({ ...states[i - 1], at: 0 }))
  })
  test('is full at 5 minutes or 200 MB, not counting time away from the app', () => {
    const log = startLog({ app: '', browser: '', date: DAY, clock: 0, declination: 0 })
    for (let at = 0; at < MAX_MS - 2000; at += 500) logTime(log, at)
    expect(isFull(log, 0)).toBe(false)
    logTime(log, 3_600_000)
    expect(isFull(log, 0)).toBe(false)
    expect(isFull(log, MAX_BYTES - 1)).toBe(false)
    expect(isFull(log, MAX_BYTES)).toBe(true)
    for (let at = 0; at <= 2000; at += 500) logTime(log, 3_600_000 + at)
    expect(isFull(log, 0)).toBe(true)
  })
})

describe('reading a file', () => {
  test('refuses one from another version, or that is something else', () => {
    const text = writeRecording(swept().log)
    expect(() => readRecording(text.replace('"version":1', '"version":2'))).toThrow('This recording was made by another version')
    for (const other of ['{}', 'null', '[]', 'not JSON']) expect(() => readRecording(other)).toThrow('This isn’t a recording of a trace')
  })
})

test('names its files by when it began, and a video for each piece', () => {
  const names = recordingNames(new Date(2027, 5, 1, 9, 5, 7), ['mp4', 'webm'])
  expect(names).toEqual({
    log: 'zenithqueue-trace-2027-06-01-090507.json',
    videos: ['zenithqueue-trace-2027-06-01-090507-1.mp4', 'zenithqueue-trace-2027-06-01-090507-2.webm'],
  })
})

test('says how long and how large in plain words', () => {
  expect([timeText(400), timeText(1000), timeText(59_000), timeText(60_000), timeText(125_400)]).toEqual([
    '0 seconds', '1 second', '59 seconds', '1 minute', '2 minutes 5 seconds',
  ])
  expect([sizeText(1000), sizeText(1_500_000), sizeText(94_600_000)]).toEqual(['0.1 MB', '1.5 MB', '95 MB'])
})
