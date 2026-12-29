import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { test } from '@playwright/test'
import { exportGear } from '../../scripts/export-gear.mjs'

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {import('@playwright/test').Locator} Locator */

export const MOVIES_DIR = join(process.cwd(), '.docs-movies')

/**
 * A made-up tree line as an Observer Pro .hzn file. Never use a real one here.
 * @returns {Buffer}
 */
export function exampleHzn() {
  const wave = (/** @type {number} */ az, /** @type {number} */ turns) => Math.sin((az * turns * Math.PI) / 180)
  const lines = Array.from({ length: 360 }, (_, az) => {
    const alt = 24 + 12 * wave(az + 200, 1) + 5 * wave(az, 5) + 3 * wave(az, 17)
    return `${az},${Math.max(0, alt).toFixed(2)}`
  })
  return Buffer.from(lines.join('\n'))
}

/**
 * Answer for the preview pack with made-up pictures, so no recording shows a survey image and each
 * one looks the same with or without a pack on this machine.
 * @param {Page} page
 * @returns {Promise<void>}
 */
export async function examplePreviews(page) {
  // The middle 300 by 200 is the frame, and the rest is the sky around it that a turned frame takes in.
  const side = Math.ceil(Math.hypot(300, 200))
  const [left, top] = [(300 - side) / 2, (200 - side) / 2]
  const stars = [[-8, -34], [262, -52], [318, 40], [-22, 170], [70, 240], [240, 222], [150, -66], [306, 214]]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.5" fill="#ddd"/>`)
    .join('')
  const picture = (/** @type {string} */ color) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}" viewBox="${left} ${top} ${side} ${side}">` +
    `<rect x="${left}" y="${top}" width="${side}" height="${side}" fill="#000"/>${stars}` +
    `<ellipse cx="150" cy="95" rx="70" ry="45" fill="${color}"/>` +
    '<text x="150" y="185" fill="#aaa" font="16px sans-serif" text-anchor="middle">Made-up picture</text></svg>'
  const colors = ['#a33', '#287f86', '#7a5a9e']
  const made = { kind: 'narrowband', source: 'made-up', credit: 'Drawn for this recording.', license: 'MIT' }
  // A picture for each scope, since each says how much sky it covers.
  const pictures = exportGear().rigs.flatMap(({ id: rig, frameArcmin: [wide, high] }) =>
    colors.map((color, i) => ({
      rig,
      name: `images/${rig}-${i}.svg`,
      body: picture(color),
      covers: /** @type {[number, number]} */ ([(wide * side) / 300, (wide * side) / 300]),
    })),
  )
  /** @type {{ targets: { id: string }[] }} */
  const { targets } = JSON.parse(readFileSync(join(process.cwd(), 'src/data/targets.json'), 'utf8'))
  const filters = ['l-pro', 'l-extreme', 'antlia-hb-sii', 'askar-d2']
  const pack = {
    version: 1,
    sources: { 'made-up': { name: 'Made-up pictures' } },
    images: Object.fromEntries(
      pictures.map(({ name, body, covers }) => [
        name,
        { ...made, width: side, height: side, covers, bytes: Buffer.byteLength(body) },
      ]),
    ),
    targets: Object.fromEntries(
      targets.map(({ id }, i) => {
        const keys = ['f10', 'f4'].flatMap((rig) =>
          filters.map((filter) => [`${rig}:${filter}`, `images/${rig}-${i % colors.length}.svg`]),
        )
        return [id, { previews: Object.fromEntries(keys) }]
      }),
    ),
  }
  await page.route('**/previews/**', (route) => {
    const asked = new URL(route.request().url()).pathname.split('/previews/')[1]
    if (asked === 'pack.json') return route.fulfill({ json: pack })
    const found = pictures.find(({ name }) => name === asked)
    return found ? route.fulfill({ contentType: 'image/svg+xml', body: found.body }) : route.fulfill({ status: 404 })
  })
}

/**
 * Record `steps` as docs/media/<name>.gif. Open the first screen before calling this, so the movie
 * doesn't start on a blank page. The recording is the size of the page, or that times `scale`, for one
 * with too much movement to stay under the limit.
 * @param {Page} page
 * @param {string} name
 * @param {() => Promise<void>} steps
 * @param {number} [scale]
 * @returns {Promise<void>}
 */
export async function record(page, name, steps, scale = 1) {
  const size = page.viewportSize()
  if (!size) throw new Error('The page has no fixed size to record')
  // Video needs even sides.
  const even = (/** @type {number} */ side) => 2 * Math.round((side * scale) / 2)
  const smaller = { width: even(size.width), height: even(size.height) }
  mkdirSync(MOVIES_DIR, { recursive: true })
  await drawPointer(page)
  await page.mouse.move(size.width * 0.6, size.height * 0.6)
  await page.screencast.start({ path: join(MOVIES_DIR, `${name}.webm`), size: smaller })
  await page.waitForTimeout(600)
  await steps()
  await page.waitForTimeout(600)
  await page.screencast.stop()
  // Written last: the converter skips a recording that failed part way.
  const spec = relative(process.cwd(), test.info().file)
  writeFileSync(join(MOVIES_DIR, `${name}.json`), JSON.stringify({ spec }))
}

/**
 * Recordings leave out the mouse pointer, so draw one that swells when pressed. It goes inside an open
 * dialog, which covers everything outside it.
 * @param {Page} page
 * @returns {Promise<void>}
 */
async function drawPointer(page) {
  await page.evaluate(() => {
    const dot = document.createElement('div')
    dot.style.cssText =
      'position:fixed;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;' +
      'background:rgba(255,255,255,.6);box-shadow:0 0 0 3px rgba(240,179,90,.9);' +
      'pointer-events:none;z-index:2;transition:transform .12s'
    document.body.append(dot)
    addEventListener('pointermove', (e) => {
      const host = document.querySelector('dialog[open]') ?? document.body
      if (dot.parentNode !== host) host.append(dot)
      dot.style.left = `${e.clientX}px`
      dot.style.top = `${e.clientY}px`
    })
    addEventListener('pointerdown', () => void (dot.style.transform = 'scale(1.7)'))
    addEventListener('pointerup', () => void (dot.style.transform = ''))
  })
}

/**
 * Move to a control at a pace the eye can follow, then click it.
 * @param {Page} page
 * @param {Locator} target
 * @returns {Promise<void>}
 */
export async function click(page, target) {
  await target.scrollIntoViewIfNeeded()
  const box = await target.boundingBox()
  if (!box) throw new Error('The control to click is not on screen')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 30 })
  await page.waitForTimeout(350)
  await page.mouse.down()
  await page.waitForTimeout(150)
  await page.mouse.up()
}

/**
 * Click a file button and choose `file`. Recordings can't show the file picker, so say it in a caption first.
 * @param {Page} page
 * @param {Locator} button
 * @param {{ name: string, mimeType: string, buffer: Buffer }} file
 * @returns {Promise<void>}
 */
export async function chooseFile(page, button, file) {
  const chooser = page.waitForEvent('filechooser')
  await click(page, button)
  await (await chooser).setFiles(file)
}

/**
 * Show a caption along the bottom, and leave time to read it. The next one replaces it.
 * @param {Page} page
 * @param {string} text
 * @returns {Promise<void>}
 */
export async function caption(page, text) {
  await page.evaluate((words) => {
    let el = document.getElementById('docs-caption')
    if (!el) {
      el = document.createElement('div')
      el.id = 'docs-caption'
      el.style.cssText =
        'position:fixed;left:50%;bottom:20px;transform:translateX(-50%);width:max-content;max-width:90vw;' +
        'padding:10px 18px;border-radius:8px;background:#f0b35a;color:#0b0d12;' +
        'font:600 20px/1.3 system-ui,sans-serif;text-align:center;pointer-events:none;z-index:1'
      document.body.append(el)
    }
    el.textContent = words
  }, text)
  await page.waitForTimeout(900 + text.length * 35)
}
