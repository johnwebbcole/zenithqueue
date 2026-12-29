import { describe, expect, test, vi } from 'vitest'
import { ABSOLUTE_WAIT_MS, cameraDirection } from '../core/trace.js'
import { askForMotion, screenAngle, traceSupport, watchAim } from './motion.js'

/** @typedef {import('./motion.js').Aim} Aim */

/** A phone sending events 20 ms apart, and what came of them. */
function phone() {
  const target = new EventTarget()
  let t = 0
  /** @type {Aim[]} */
  const aims = []
  const stop = watchAim((aim) => aims.push(aim), { target, now: () => t })
  const send = (/** @type {string} */ type, /** @type {Record<string, unknown>} */ fields, times = 1) => {
    for (let i = 0; i < times; i++) {
      t += 20
      target.dispatchEvent(Object.assign(new Event(type), { absolute: false, ...fields }))
    }
  }
  return { target, aims, stop, send, wait: (/** @type {number} */ ms) => (t += ms), last: () => aims.at(-1) }
}

/** Upright and facing north, by whatever alpha is measured from. */
const UPRIGHT = { alpha: 0, beta: 90, gamma: 0 }
const FLAT = { alpha: 0, beta: 10, gamma: 0 }
const NOTHING = { alpha: null, beta: null, gamma: null }
const PLAIN = 'deviceorientation'
const ABSOLUTE = 'deviceorientationabsolute'

describe('Android style', () => {
  test('an absolute event gives north at once', () => {
    const { send, aims } = phone()
    send(ABSOLUTE, { alpha: 90, beta: 120, gamma: 0, absolute: true })
    expect(aims).toEqual([
      {
        t: 20,
        matrix: expect.any(Array),
        heading: expect.closeTo(270, 6),
        height: expect.closeTo(30, 6),
        roll: expect.closeTo(0, 6),
        north: 'known',
      },
    ])
  })
  test('plain events are ignored where absolute ones arrive, even when they come first', () => {
    const { send, aims } = phone()
    send(PLAIN, { ...UPRIGHT, alpha: 200 }, 5)
    for (let i = 0; i < 100; i++) {
      send(ABSOLUTE, { ...UPRIGHT, absolute: true })
      send(PLAIN, { ...UPRIGHT, alpha: 200 })
    }
    expect(aims).toHaveLength(100)
    expect(aims.every((aim) => aim.north === 'known' && Math.abs(aim.heading ?? 9) < 1e-6)).toBe(true)
  })
  test('with no absolute direction, it says so once it has waited, and gives no heading', () => {
    const { send, aims, wait, last } = phone()
    send(ABSOLUTE, { ...NOTHING, absolute: true })
    send(PLAIN, UPRIGHT)
    expect(aims).toEqual([])
    wait(ABSOLUTE_WAIT_MS)
    send(PLAIN, { alpha: 0, beta: 120, gamma: 0 })
    expect(last()).toMatchObject({ north: 'none', heading: null, height: expect.closeTo(30, 6) })
    send(ABSOLUTE, { ...UPRIGHT, absolute: true })
    expect(last()).toMatchObject({ north: 'known', heading: expect.closeTo(0, 6) })
  })
  test('a plain event that says it is absolute is trusted', () => {
    const { send, last } = phone()
    send(PLAIN, { ...UPRIGHT, absolute: true })
    expect(last()?.north).toBe('known')
  })
})

describe('iPhone style', () => {
  // Alpha's zero is 40° clockwise of north, so the compass reads 40 while alpha gives 0.
  const compass = { webkitCompassHeading: 40, webkitCompassAccuracy: 10 }

  test('north is learned lying flat for a second, and kept when raised', () => {
    const { send, aims, last } = phone()
    send(PLAIN, { ...FLAT, ...compass }, 50)
    expect(new Set(aims.map((aim) => aim.north))).toEqual(new Set(['hold-flat']))
    expect(aims.every((aim) => aim.heading === null)).toBe(true)
    send(PLAIN, { ...FLAT, ...compass })
    expect(last()?.north).toBe('known')
    // Upright, the compass has nothing useful to say.
    send(PLAIN, { ...UPRIGHT, webkitCompassHeading: 211, webkitCompassAccuracy: 10 }, 100)
    expect(last()).toMatchObject({ north: 'known', heading: expect.closeTo(40, 6), height: expect.closeTo(0, 6) })
  })
  test('the matrix is turned to the same north as the heading', () => {
    const { send, last } = phone()
    send(PLAIN, { ...FLAT, ...compass }, 51)
    send(PLAIN, { alpha: 0, beta: 110, gamma: 0, ...compass })
    const aim = /** @type {Aim} */ (last())
    expect(cameraDirection(aim.matrix)).toEqual({ heading: expect.closeTo(40, 6), height: expect.closeTo(20, 6) })
  })
  test('north is lost after a break', () => {
    const { send, wait, last } = phone()
    send(PLAIN, { ...FLAT, ...compass }, 51)
    wait(1500)
    send(PLAIN, { ...UPRIGHT, ...compass })
    expect(last()).toMatchObject({ north: 'hold-flat', heading: null })
  })
  test('a compass with no reading, or that gives no accuracy, teaches it nothing', () => {
    for (const accuracy of [-1, undefined]) {
      const { send, last } = phone()
      send(PLAIN, { ...FLAT, webkitCompassHeading: 0, webkitCompassAccuracy: accuracy }, 200)
      expect(last()?.north).toBe('hold-flat')
    }
  })
})

test('events with no angles are skipped', () => {
  const { send, aims } = phone()
  send(PLAIN, NOTHING)
  send(ABSOLUTE, { ...UPRIGHT, gamma: null, absolute: true })
  send(PLAIN, { ...NOTHING, webkitCompassHeading: 10, webkitCompassAccuracy: 5 })
  expect(aims).toEqual([])
})

test('stopping removes both listeners', () => {
  const { target, send, aims, stop } = phone()
  const remove = vi.spyOn(target, 'removeEventListener')
  stop()
  expect(remove.mock.calls.map(([type]) => type).sort()).toEqual([PLAIN, ABSOLUTE])
  send(ABSOLUTE, { ...UPRIGHT, absolute: true })
  send(PLAIN, { ...UPRIGHT, absolute: true })
  expect(aims).toEqual([])
})

describe('askForMotion', () => {
  test('needs no asking where there is nothing to ask', async () => {
    expect(await askForMotion({ DeviceOrientationEvent: class {} })).toBe('granted')
  })
  test('is unsupported without the event', async () => {
    expect(await askForMotion({})).toBe('unsupported')
  })
  test('asks before anything is awaited, because iOS only allows that straight from a tap', async () => {
    const requestPermission = vi.fn(async () => 'granted')
    const answer = askForMotion({ DeviceOrientationEvent: { requestPermission } })
    expect(requestPermission).toHaveBeenCalledOnce()
    expect(await answer).toBe('granted')
  })
  test.each([
    ['a refusal', async () => 'denied'],
    ['a rejected request', async () => Promise.reject(new Error('NotAllowedError'))],
    [
      'a request that throws',
      () => {
        throw new Error('NotAllowedError')
      },
    ],
  ])('%s is denied', async (_, requestPermission) => {
    expect(await askForMotion({ DeviceOrientationEvent: { requestPermission } })).toBe('denied')
  })
})

describe('traceSupport', () => {
  const coarse = (/** @type {boolean} */ matches) => (/** @type {string} */ query) => ({
    matches: query === '(pointer: coarse)' && matches,
  })

  test('says what a phone has', () => {
    const win = {
      isSecureContext: true,
      navigator: { mediaDevices: { getUserMedia: async () => {} } },
      DeviceOrientationEvent: class {},
      matchMedia: coarse(true),
    }
    expect(traceSupport(win)).toEqual({ secure: true, camera: true, motion: true, touch: true })
  })
  test('says what is missing on an insecure page', () => {
    expect(traceSupport({ isSecureContext: false, navigator: {}, matchMedia: coarse(false) })).toEqual({
      secure: false,
      camera: false,
      motion: false,
      touch: false,
    })
  })
})

test('how the screen is turned, on phones that say it either way', () => {
  expect(screenAngle({ screen: { orientation: { angle: 270 } } })).toBe(270)
  expect(screenAngle({ screen: { orientation: { angle: 90 } }, orientation: 0 })).toBe(0)
  expect(screenAngle({ orientation: -90 })).toBe(270)
  expect(screenAngle({ orientation: 90 })).toBe(90)
  expect(screenAngle({})).toBe(0)
})
