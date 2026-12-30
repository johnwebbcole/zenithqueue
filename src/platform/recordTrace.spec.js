import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { MAX_BYTES, readRecording } from '../core/traceRecording.js'
import { beginTrace, traceStep } from '../core/traceSession.js'
import { recordTrace } from './recordTrace.js'

/** @typedef {import('../core/traceSession.js').TraceEvent} TraceEvent */

const site = { name: 'Chicago', lat: 41.9, lon: -87.6, elevM: 180, tz: 'America/Chicago' }
const DAY = new Date('2027-06-21T16:00:00Z')

/** Stands in for the browser's recorder. */
class Pretend extends EventTarget {
  /** @type {Pretend[]} */
  static made = []
  static types = ['video/mp4', 'video/webm']
  static isTypeSupported = (/** @type {string} */ type) => Pretend.types.includes(type)
  state = 'inactive'
  /** @param {MediaStream} stream @param {MediaRecorderOptions} options */
  constructor(stream, options) {
    super()
    this.options = options
    this.mimeType = options.mimeType ?? ''
    Pretend.made.push(this)
  }
  start() {
    this.state = 'recording'
  }
  /** @param {number} size */
  give(size) {
    this.dispatchEvent(Object.assign(new Event('dataavailable'), { data: { size, type: '' } }))
  }
  stop() {
    this.state = 'inactive'
    queueMicrotask(() => {
      this.dispatchEvent(Object.assign(new Event('dataavailable'), { data: new Blob(['end']) }))
      this.dispatchEvent(new Event('stop'))
    })
  }
}
const stream = /** @type {MediaStream} */ (/** @type {unknown} */ ({
  getVideoTracks: () => [{ getSettings: () => ({ width: 1280, height: 720 }) }],
}))
const aim = (/** @type {number} */ t) => /** @type {const} */ ({ type: 'aim', aim: { t, heading: 1, height: 10, north: 'known' } })
const canvas = (/** @type {number[]} */ bytes) =>
  /** @type {HTMLCanvasElement} */ (/** @type {unknown} */ ({
    width: 120,
    height: 160,
    toBlob: (/** @type {BlobCallback} */ done) => done(new Blob([new Uint8Array(bytes)], { type: 'image/png' })),
  }))

let clock = 0
/** @param {unknown} [Recorder] */
function begin(Recorder = Pretend) {
  let session = beginTrace(site, DAY)
  const onchange = vi.fn()
  const recorder = recordTrace({
    declination: session.declination,
    onchange,
    now: () => clock,
    date: DAY,
    Recorder: /** @type {typeof MediaRecorder | undefined} */ (Recorder),
  })
  const send = (/** @type {TraceEvent} */ event) => {
    const was = session
    session = traceStep(was, event)
    recorder.event(event, was, session)
  }
  send({ type: 'start' })
  return { recorder, send, onchange }
}
const logOf = async (/** @type {{ files: File[] }} */ { files }) => readRecording(await /** @type {File} */ (files[0]).text())

beforeEach(() => {
  clock = 0
  Pretend.made = []
  Pretend.types = ['video/mp4', 'video/webm']
})
afterEach(() => vi.useRealTimers())

describe('the video', () => {
  test.each([
    [['video/mp4', 'video/webm'], 'mp4'],
    [['video/webm'], 'webm'],
  ])('with %j on offer is %s', async (types, ending) => {
    Pretend.types = types
    const { recorder } = begin()
    recorder.camera(stream)
    const { files } = await recorder.finish()
    expect(files.map(({ name }) => name.split('.').at(-1))).toEqual(['json', ending])
    expect(files[1]?.size).toBeGreaterThan(0)
  })

  test('leaving the app and coming back makes two pieces, and the log says when each began', async () => {
    const { recorder } = begin()
    clock = 100
    recorder.camera(stream)
    clock = 900
    recorder.camera(null)
    clock = 5000
    recorder.camera(stream)
    clock = 6000
    const made = await recorder.finish()
    expect(made.files).toHaveLength(3)
    expect((await logOf(made)).video).toMatchObject([
      { file: made.files[1]?.name, from: 100, to: 900, width: 1280, height: 720 },
      { file: made.files[2]?.name, from: 5000, to: 6000 },
    ])
  })

  class Throws extends Pretend {
    start() {
      throw new Error('No')
    }
  }
  test.each([
    ['no recorder in the browser', null],
    ['no type it can write', Object.assign(class extends Pretend {}, { isTypeSupported: () => false })],
    ['one that throws', Throws],
  ])('%s leaves the log, and says there is no video', async (_, Recorder) => {
    const { recorder, send } = begin(Recorder)
    expect(() => recorder.camera(stream)).not.toThrow()
    send(aim(10))
    const made = await recorder.finish()
    expect(made.files).toHaveLength(1)
    expect(made.noVideo).toBe(true)
    expect((await logOf(made)).events).toHaveLength(2)
  })

  test('one that never says it stopped doesn’t hold up the rest', async () => {
    vi.useFakeTimers()
    const { recorder } = begin()
    recorder.camera(stream)
    const [made] = Pretend.made
    if (made) made.stop = () => {}
    made?.give(1)
    const done = recorder.finish()
    await vi.advanceTimersByTimeAsync(5000)
    expect((await done).files.length).toBeGreaterThan(0)
  })
})

describe('the limits', () => {
  test('5 minutes stops it, keeps what it has and says so once', async () => {
    const { recorder, send, onchange } = begin()
    recorder.camera(stream)
    for (clock = 0; clock < 302_000; clock += 500) send(aim(clock))
    expect(Pretend.made[0]?.state).toBe('inactive')
    expect(onchange).toHaveBeenCalledExactlyOnceWith('full')
    const log = await logOf(await recorder.finish())
    expect(log.ended).toBe('full')
    expect(log.events.length).toBeLessThan(605)
  })
  test('so does 200 MB', () => {
    const { recorder, onchange } = begin()
    recorder.camera(stream)
    Pretend.made[0]?.give(MAX_BYTES)
    expect(onchange).toHaveBeenCalledExactlyOnceWith('full')
    expect(Pretend.made[0]?.state).toBe('inactive')
  })
})

test('small pictures are kept twice a second, as they were', async () => {
  const { recorder } = begin()
  for (const t of [0, 100, 450, 500, 700, 1010]) recorder.picture(canvas([137, 80, 0, 255]), t)
  const { pictures } = await logOf(await recorder.finish())
  expect(pictures.map(({ t }) => t)).toEqual([0, 500, 1010])
  expect(pictures[0]).toEqual({ t: 0, width: 120, height: 160, png: 'iVAA/w==' })
})

test('dropping it stops the video, and nothing after counts', () => {
  const { recorder, send } = begin()
  recorder.camera(stream)
  recorder.drop()
  expect(Pretend.made[0]?.state).toBe('inactive')
  expect(() => {
    recorder.camera(stream)
    send(aim(1))
  }).not.toThrow()
  expect(Pretend.made).toHaveLength(1)
})
