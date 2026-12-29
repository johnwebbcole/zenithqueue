import { expect, test } from '@playwright/test'
import { click, record } from './support.js'

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {{ h: number, e: number }} Aim  degrees clockwise from true north, and above the horizon */

// A phone, which is what the button is shown on. No real camera or sensor is used.
test.use({
  viewport: { width: 320, height: 568 },
  hasTouch: true,
  isMobile: true,
  permissions: ['accelerometer', 'gyroscope', 'magnetometer'],
})

/** Made-up trees. @param {number} h */
const yard = (h) => 18 + 9 * Math.sin((h * Math.PI) / 90) + 5 * Math.sin((h * Math.PI) / 45)

/**
 * Stand in for a phone: a drawn yard for its camera, and motion events for the way it is held.
 * Both follow `window.aim`, a turn at a time.
 */
function pretendPhone() {
  /** How far a compass points from true north in Chicago, roughly. */
  const compassOff = -4
  const DEG_PER_PX = 60 / 320
  const at = { h: 0, e: 12 }
  const want = { h: 0, e: 12 }
  Object.assign(window, { aim: want })
  const trees = (/** @type {number} */ h) => 18 + 9 * Math.sin((h * Math.PI) / 90) + 5 * Math.sin((h * Math.PI) / 45)
  const canvas = Object.assign(document.createElement('canvas'), { width: 240, height: 320 })
  const pen = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'))
  setInterval(() => {
    const alpha = (((compassOff - at.h) % 360) + 360) % 360
    const event = new Event('deviceorientationabsolute')
    window.dispatchEvent(Object.assign(event, { alpha, beta: 90 + at.e, gamma: 0, absolute: true }))
  }, 20)
  let drawn = ''
  // The phone turns in two jumps and is drawn only when it does, since every change adds to the GIF.
  setInterval(() => {
    const near = Math.abs(want.h - at.h) < 4
    at.h = near ? want.h : (at.h + 3 * want.h) / 4
    at.e = near ? want.e : (at.e + 3 * want.e) / 4
    if (drawn === `${at.h} ${at.e}`) return
    drawn = `${at.h} ${at.e}`
    pen.fillStyle = '#8fb8dc'
    pen.fillRect(0, 0, 240, 320)
    pen.fillStyle = '#27452f'
    pen.beginPath()
    pen.moveTo(0, 320)
    for (let x = 0; x <= 240; x += 4) pen.lineTo(x, 160 - (trees(at.h + (x - 120) * DEG_PER_PX) - at.e) / DEG_PER_PX)
    pen.lineTo(240, 320)
    pen.fill()
  }, 120)
  navigator.mediaDevices.getUserMedia = () => {
    drawn = ''
    return Promise.resolve(canvas.captureStream(8))
  }
}

/** @param {Page} page @param {Aim} to */
const point = (page, to) =>
  page.evaluate((aim) => void Object.assign(/** @type {Window & { aim?: Aim }} */ (window).aim ?? {}, aim), to)

test('trace', async ({ page }) => {
  // A city center and a summer morning with the moon down.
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

  await record(page, 'trace', async () => {
    await click(page, start)
    await click(page, page.getByRole('button', { name: 'Start', exact: true }))
    await expect(page.getByText('Direction 0° (north)')).toBeVisible()
    await point(page, { h: 0, e: yard(0) })
    await page.waitForTimeout(800)
    const mark = page.getByRole('button', { name: 'Mark', exact: true })
    await click(page, mark)
    const turns = 13
    for (let i = 1; i < turns; i++) {
      const h = (i * 360) / turns
      await point(page, { h, e: yard(h) })
      // Long enough to settle, since a mark is the average of the last moments.
      await page.waitForTimeout(480)
      await page.mouse.down()
      await page.mouse.up()
    }
    await expect(page.getByText('13 marks')).toBeVisible()
    await click(page, page.getByRole('button', { name: 'Finish', exact: true }))
    await expect(page.getByRole('radio', { name: 'Traced tree line' })).toBeChecked()
    await toTop()
    await page.waitForTimeout(600)
  })
})
