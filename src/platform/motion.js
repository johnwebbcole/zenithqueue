/**
 * The phone's motion sensors and compass, as a web page sees them. Nothing here saves or sends a
 * reading (D-48).
 */
import {
  ABSOLUTE_WAIT_MS,
  NorthFinder,
  cameraDirection,
  cameraRoll,
  rotationMatrix,
  turnMatrix,
  wrap360,
} from '../core/trace.js'

/**
 * Where north stands: 'hold-flat' is an iPhone that must be held flat to find it, and 'none' is a
 * device that gives angles but no direction.
 * @typedef {'known' | 'hold-flat' | 'none'} North
 */
/**
 * @typedef {object} Aim
 * @property {number} t  milliseconds, by `now`
 * @property {import('../core/trace.js').Matrix} matrix  turned to the phone's north, like `heading`,
 *   once north is known. Before that only its tilt means anything.
 * @property {number | null} heading  the camera's, from the phone's own north. Null until north is
 *   known, and near straight up or down.
 * @property {number} height  the camera's, in degrees above the horizon
 * @property {number | null} roll
 * @property {North} north
 */
/**
 * The fields read off an event. WebKit adds the compass ones on an iPhone.
 * @typedef {object} Reading
 * @property {number | null} [alpha]
 * @property {number | null} [beta]
 * @property {number | null} [gamma]
 * @property {boolean} [absolute]
 * @property {number | null} [webkitCompassHeading]
 * @property {number | null} [webkitCompassAccuracy]
 */
/** @typedef {{ requestPermission?: () => Promise<string> }} OrientationEvents */
/**
 * @typedef {object} TraceWindow  the part of `window` used here
 * @property {boolean} [isSecureContext]
 * @property {{ mediaDevices?: { getUserMedia?: unknown } }} [navigator]
 * @property {unknown} [DeviceOrientationEvent]
 * @property {(query: string) => { matches: boolean }} [matchMedia]
 */

/**
 * What this device has of the things a trace needs.
 * @param {TraceWindow} [win]
 * @returns {{ secure: boolean, camera: boolean, motion: boolean, touch: boolean }}
 */
export function traceSupport(win = window) {
  return {
    secure: win.isSecureContext === true,
    camera: typeof win.navigator?.mediaDevices?.getUserMedia === 'function',
    motion: !!win.DeviceOrientationEvent,
    touch: win.matchMedia?.('(pointer: coarse)').matches === true,
  }
}

/**
 * How far the screen is turned from the way the sensors measure. `window.orientation` is asked first:
 * it is the older of the two, every phone has it, and the emulated iPhone gets the other one wrong.
 * @param {{ screen?: { orientation?: { angle: number } }, orientation?: number }} [win]
 * @returns {number} 0, 90, 180 or 270, as `screen.orientation.angle` should be
 */
export function screenAngle(win = window) {
  // It says -90 for 270.
  return ((win.orientation ?? win.screen?.orientation?.angle ?? 0) + 360) % 360
}

/**
 * Ask to read the motion sensors. Call it straight from a tap, before any `await`: iOS refuses it
 * once the tap is used up.
 * @param {Pick<TraceWindow, 'DeviceOrientationEvent'>} [win]
 * @returns {Promise<'granted' | 'denied' | 'unsupported'>}
 */
export function askForMotion(win = window) {
  const events = /** @type {OrientationEvents | undefined} */ (win.DeviceOrientationEvent)
  if (!events) return Promise.resolve('unsupported')
  if (typeof events.requestPermission !== 'function') return Promise.resolve('granted')
  try {
    return events.requestPermission().then(
      (answer) => (answer === 'granted' ? 'granted' : 'denied'),
      () => 'denied',
    )
  } catch {
    return Promise.resolve('denied')
  }
}

/**
 * Follow where the rear camera points.
 * @param {(aim: Aim) => void} onAim  called for each reading that has angles
 * @param {{ target?: EventTarget, now?: () => number }} [options]
 * @returns {() => void} call to stop
 */
export function watchAim(onAim, { target = window, now = () => performance.now() } = {}) {
  const finder = new NorthFinder()
  let sawAbsolute = false
  /** @type {number | null} */
  let waitingSince = null

  /** @param {Event} event */
  function onEvent(event) {
    const { alpha, beta, gamma, absolute, webkitCompassHeading, webkitCompassAccuracy } =
      /** @type {Event & Reading} */ (event)
    if (typeof alpha !== 'number' || typeof beta !== 'number' || typeof gamma !== 'number') return
    const t = now()
    const raw = rotationMatrix(alpha, beta, gamma)
    /** @type {North} */
    let north = 'known'
    /** @type {number | null} */
    let offset = 0
    if (typeof webkitCompassHeading === 'number') {
      offset = finder.update({ matrix: raw, compass: webkitCompassHeading, accuracy: webkitCompassAccuracy ?? -1, t })
      if (offset === null) north = 'hold-flat'
    } else if (event.type === 'deviceorientationabsolute') {
      sawAbsolute = true
    } else {
      // Where absolute events come, these are the same movement again, usually from another zero.
      if (sawAbsolute) return
      if (absolute !== true) {
        waitingSince ??= t
        if (t - waitingSince < ABSOLUTE_WAIT_MS) return
        north = 'none'
        offset = null
      }
    }
    const { heading, height } = cameraDirection(raw)
    onAim({
      t,
      matrix: offset ? turnMatrix(raw, offset) : raw,
      heading: heading === null || offset === null ? null : wrap360(heading + offset),
      height,
      roll: cameraRoll(raw),
      north,
    })
  }

  const names = ['deviceorientation', 'deviceorientationabsolute']
  for (const name of names) target.addEventListener(name, onEvent)
  return () => {
    for (const name of names) target.removeEventListener(name, onEvent)
  }
}
