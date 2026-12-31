import { expect, test } from '@playwright/test'
import { click, record } from './support.js'

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {Window & { turn?: (h: number, e: number, ms: number, speed: number) => Promise<void>, lean?: (deg: number) => void }} PretendWindow */

// A phone, which is what the button is shown on. No real camera or sensor is used.
test.use({
  viewport: { width: 320, height: 500 },
  hasTouch: true,
  isMobile: true,
  permissions: ['accelerometer', 'gyroscope', 'magnetometer'],
})

/**
 * Stand in for a phone: a drawn yard for its camera, and motion events for the way it is held. Both
 * follow `window.turn`, so the picture and the sensors agree. The page's clock runs fast, since a turn
 * slow enough to trace is longer than a GIF.
 */
function pretendPhone() {
  const clock = performance.now.bind(performance)
  let speed = 1
  let last = clock()
  /** The page's time, which moves only as the readings below do. */
  let time = last
  performance.now = () => time
  const later = window.setTimeout.bind(window)
  window.setTimeout = /** @type {typeof setTimeout} */ (
    (/** @type {() => void} */ run, /** @type {number | undefined} */ ms) => later(run, (ms ?? 0) / speed)
  )

  const RAD = Math.PI / 180
  /** How far a compass points from true north in Chicago, roughly. */
  const compassOff = -4
  /** Made-up trees. */
  const trees = (/** @type {number} */ h) =>
    18 + 7 * Math.sin(2 * h * RAD) + 4 * Math.sin(5 * h * RAD) + 1.5 * Math.sin(17 * h * RAD)
  const [WIDTH, HEIGHT] = [240, 320]
  /** For a picture that sees 60° from top to bottom. */
  const FOCAL = HEIGHT / 2 / Math.tan(30 * RAD)
  const path = { h0: 0, e0: 12, h1: 0, e1: 12, from: 0, ms: 1 }
  const now = () => {
    const share = Math.min(1, (performance.now() - path.from) / path.ms)
    return { h: path.h0 + (path.h1 - path.h0) * share, e: path.e0 + (path.e1 - path.e0) * share }
  }
  /** How far the phone leans to its right, in degrees. */
  let lean = 0
  /** Ends the wait for the turn under way. */
  let arrived = () => {}
  Object.assign(window, {
    lean(/** @type {number} */ deg) {
      lean = deg
    },
    turn(/** @type {number} */ h, /** @type {number} */ e, /** @type {number} */ ms, /** @type {number} */ faster) {
      speed = faster
      const at = now()
      Object.assign(path, { h0: at.h, e0: at.e, h1: h, e1: e, from: performance.now(), ms })
      // Not after a fixed time: the readings can lag the clock, which leaves the phone short of where it was turned.
      return new Promise((done) => (arrived = () => done(undefined)))
    },
  })

  /**
   * The angles of a phone turned about its camera.
   * @param {number} alpha @param {number} beta
   */
  function leaning(alpha, beta) {
    const [cA, sA, cB, sB] = [Math.cos(alpha * RAD), Math.sin(alpha * RAD), Math.cos(beta * RAD), Math.sin(beta * RAD)]
    const [c, s] = [Math.cos(lean * RAD), Math.sin(lean * RAD)]
    // The bottom row of the rotation gives beta and gamma, and the middle column gives alpha.
    const [xUp, yUp, zUp] = [-sB * s, sB * c, cB]
    const [yEast, yNorth] = [cA * s - sA * cB * c, sA * s + cA * cB * c]
    const gamma = Math.atan2(-xUp, zUp) / RAD
    const over = Math.abs(gamma) > 90
    const turned = Math.atan2(-yEast, yNorth) / RAD + (over ? 180 : 0)
    const up = Math.asin(yUp) / RAD
    return { alpha: (turned + 360) % 360, beta: over ? 180 - up : up, gamma: over ? gamma - Math.sign(gamma) * 180 : gamma }
  }

  /** As many readings as a real phone gives in that much of the page's time. */
  function read() {
    const end = time + (clock() - last) * speed
    last = clock()
    while (time < end) {
      time = Math.min(end, time + 20)
      const { h, e } = now()
      const alpha = (((compassOff - h) % 360) + 360) % 360
      const event = new Event('deviceorientationabsolute')
      window.dispatchEvent(Object.assign(event, leaning(alpha, 90 + e), { absolute: true }))
      if (time >= path.from + path.ms) arrived()
    }
  }

  const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT })
  const pen = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'))
  setInterval(() => {
    read()
    const { h, e } = now()
    const [sin, cos] = [Math.sin(e * RAD), Math.cos(e * RAD)]
    pen.fillStyle = '#8fb8dc'
    pen.fillRect(0, 0, WIDTH, HEIGHT)
    pen.fillStyle = '#27452f'
    pen.beginPath()
    pen.moveTo(-WIDTH, HEIGHT * 4)
    for (let off = -40; off <= 40; off++) {
      const alt = trees(h + off) * RAD
      const [across, up, along] = [Math.cos(alt) * Math.sin(off * RAD), Math.sin(alt), Math.cos(alt) * Math.cos(off * RAD)]
      const ahead = along * cos + up * sin
      pen.lineTo(WIDTH / 2 + (FOCAL * across) / ahead, HEIGHT / 2 - (FOCAL * (up * cos - along * sin)) / ahead)
    }
    pen.lineTo(WIDTH * 2, HEIGHT * 4)
    pen.fill()
  }, 16)
  navigator.mediaDevices.getUserMedia = () => Promise.resolve(canvas.captureStream(60))
}

/**
 * @param {Page} page
 * @param {number} h  degrees from true north
 * @param {number} e  above the horizon
 * @param {number} ms  by the page's clock
 * @param {number} speed  of that clock
 */
const turn = (page, h, e, ms, speed) =>
  page.evaluate(
    ([h = 0, e = 0, ms = 0, speed = 1]) => /** @type {PretendWindow} */ (window).turn?.(h, e, ms, speed),
    [h, e, ms, speed],
  )

/**
 * The Horizon screen of a phone in Chicago, a city center, on a summer morning with the moon down.
 * @param {Page} page
 */
async function openHorizon(page) {
  const site = { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' }
  const saved = JSON.stringify({ site, horizons: [], horizonId: null })
  await page.clock.setFixedTime(new Date('2027-06-21T16:00:00Z'))
  await page.addInitScript((text) => localStorage.setItem('zenithqueue.settings', text), saved)
  await page.addInitScript(pretendPhone)
  await page.goto('/#setup')
  const start = page.getByRole('button', { name: 'Trace with this phone' })
  await expect(start).toBeVisible()
  // The sections after the tree line are left out, which keeps the GIF small.
  await page.addStyleTag({ content: 'main { padding-bottom: 640px } main section:nth-of-type(n + 3), main > p { display: none }' })
  const toTop = () => page.getByRole('heading', { name: 'Tree line' }).evaluate((heading) => heading.scrollIntoView())
  await toTop()
  return { start, toTop }
}

test('trace', async ({ page }) => {
  const { start, toTop } = await openHorizon(page)

  await record(page, 'trace', async () => {
    await click(page, start)
    await click(page, page.getByRole('button', { name: 'In my hand' }))
    await expect(page.getByText('Tilt the phone slowly')).toBeVisible()
    const pause = page.getByRole('button', { name: 'Pause' })
    for (let i = 0; i < 4 && !(await pause.isVisible()); i++) await turn(page, 0, i % 2 ? 12 : 24, 4000, 4)
    await expect(pause).toBeVisible()
    await turn(page, 0, 18, 1000, 4)
    const round = page.getByText('That is all the way round')
    // On past north until it says so, however quick this machine is.
    for (let h = 40; h <= 720 && !(await round.isVisible()); h += 40) await turn(page, h, 18, 5000, 10)
    await click(page, page.getByRole('button', { name: 'Finish', exact: true }))
    await expect(page.getByRole('radio', { name: 'Traced tree line' })).toBeChecked()
    await toTop()
    await page.waitForTimeout(600)
  }, 0.8)
})

test('trace on a tripod', async ({ page }) => {
  const { start, toTop } = await openHorizon(page)
  const button = (/** @type {string} */ name) => page.getByRole('button', { name, exact: true })
  const lean = (/** @type {number} */ deg) => page.evaluate((deg) => /** @type {PretendWindow} */ (window).lean?.(deg), deg)
  await lean(5)

  await record(page, 'trace-tripod', async () => {
    await click(page, start)
    await click(page, button('On a tripod'))
    await click(page, button('Clamped'))
    for (const deg of [4, 2, 0]) {
      await lean(deg)
      await page.waitForTimeout(200)
    }
    await expect(page.getByText('Turn the head 90°')).toBeVisible()
    await turn(page, 100, 12, 4000, 6)
    await expect(page.getByText('It stays level')).toBeVisible()
    await click(page, button('Next'))
    for (const tilt of [6, 27, 6, 27]) {
      if (!(await page.getByText('Face your tallest trees').isVisible())) break
      await turn(page, 100, tilt, 5000, 6)
    }
    await turn(page, 100, 18, 1500, 4)
    await expect(button('Locked')).toBeVisible()
    await click(page, button('Locked'))
    await turn(page, 0, 18, 4000, 6)
    await expect(page.getByText('Pointing north')).toBeVisible()
    await page.waitForTimeout(500)
    await click(page, button('Start sweep'))
    for (let h = 40; h <= 360; h += 40) await turn(page, h, 18, 5000, 14)
    await expect(page.getByText('Stop on your spot')).toBeVisible()
    await turn(page, 360, 18, 1500, 3)
    await click(page, button('On the spot'))
    await expect(page.getByRole('radio', { name: 'Traced tree line' })).toBeChecked()
    await toTop()
    await page.waitForTimeout(600)
  }, 0.65)
})
