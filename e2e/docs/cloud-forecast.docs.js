import { expect, test } from '@playwright/test'
import { caption, click, exampleHzn, examplePreviews, record } from './support.js'

/** A city center and a made-up tree line. Never record a real site. */
const settings = JSON.stringify({
  site: { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' },
  horizons: [
    {
      id: 'mask-1',
      name: 'Example yard',
      points: exampleHzn()
        .toString()
        .split('\n')
        .map((line) => {
          const [az, alt] = line.split(',').map(Number)
          return { az, alt }
        }),
    },
  ],
  horizonId: 'mask-1',
})

/** Made-up cloud for each evening from January 5, in percent, a steady 5 °C and light haze. No weather service is ever asked. */
const CLOUD = [10, 25, 85, 5, 60]
const FIRST = Date.parse('2027-01-05T00:00Z') / 1000
const time = Array.from({ length: 16 * 24 }, (_, i) => FIRST + i * 3600)
/** A day of cloud runs from noon to noon in Chicago, 18:00 in Greenwich. */
const cloudOn = (/** @type {number} */ hour) => CLOUD[Math.max(0, Math.floor((hour - 18) / 24))] ?? 50

/** Answer for both weather services, at all their addresses. */
async function answerForecast(/** @type {import('@playwright/test').Page} */ page, /** @type {(hour: number) => number} */ cloud) {
  const headers = { 'access-control-allow-origin': '*' }
  await page.route('https://api.open-meteo.com/**', (route) =>
    route.fulfill({
      json: { hourly: { time, cloud_cover: time.map((_, i) => cloud(i)), temperature_2m: time.map(() => 5) } },
      headers,
    }),
  )
  // Haze goes 7 days, and thickens slowly from the first evening.
  const hours = time.slice(0, 7 * 24)
  await page.route('https://air-quality-api.open-meteo.com/**', (route) =>
    route.fulfill({
      json: { hourly: { time: hours, aerosol_optical_depth: hours.map((_, i) => Math.max(0.05, (i - 22) * 0.02)) } },
      headers,
    }),
  )
  // Seeing goes from average to poor by midnight in Chicago, with two cloudy hours before dawn.
  await page.route('https://geo.weather.gc.ca/**', (route) => {
    const at = new URL(route.request().url()).searchParams.get('time') ?? ''
    const hour = Number(at.slice(11, 13))
    const value = hour < 5 ? 3 : hour < 10 ? 2 : 0
    const properties = { value, time: at, dim_reference_time: '2027-01-05T18:00:00Z' }
    return route.fulfill({ json: { features: [{ properties }] }, headers })
  })
}

async function start(/** @type {import('@playwright/test').Page} */ page) {
  await page.clock.setFixedTime(new Date('2027-01-05T16:00:00-06:00'))
  // Already backed up, so the reminder doesn't take up the small screen.
  await page.addInitScript((saved) => {
    localStorage.setItem('zenithqueue.settings', saved)
    localStorage.setItem('zenithqueue.backup', JSON.stringify({ exported: '2027-01-01T18:00:00Z', settings: saved }))
  }, settings)
  await examplePreviews(page)
}

test.use({ viewport: { width: 390, height: 460 } })

test('cloud-forecast', async ({ page }) => {
  await start(page)
  await answerForecast(page, cloudOn)
  await page.goto('/#targets?scope=f4&through=2027-01-09')
  const nights = page.getByRole('group', { name: 'Tick the nights you expect to be clear' })
  await expect(nights).toBeVisible()
  await nights.evaluate((group) => group.scrollIntoView())

  await record(page, 'cloud-forecast', async () => {
    await caption(page, 'It says what it sends')
    await click(page, page.getByRole('checkbox', { name: 'Use a cloud and temperature forecast' }))
    await expect(page.getByText('Fetched just now')).toBeVisible()
    await nights.evaluate((group) => group.scrollIntoView())
    await caption(page, 'The clear nights are ticked')
    await click(page, page.getByRole('checkbox', { name: /Jan 6/ }))
    await caption(page, 'A night you set stays as you set it')
  }, 0.82)

  await expect(page.getByRole('checkbox', { name: /Jan 6 25% cloud/ })).not.toBeChecked()
  await expect(page.getByRole('checkbox', { name: /Jan 7 85% cloud/ })).not.toBeChecked()
  await expect(page.getByRole('checkbox', { name: /Jan 8 5% cloud/ })).toBeChecked()
})

test('sky-rows', async ({ page }) => {
  await start(page)
  // Clear at dark, 6 PM in Chicago and hour 24, then clouding over.
  await answerForecast(page, (hour) => Math.min(90, Math.max(0, (hour - 26) * 10)))
  await page.goto('/#targets/ic443?scope=f4')
  const tick = page.getByRole('checkbox', { name: 'Use a cloud and temperature forecast' })
  await expect(tick).toBeVisible()
  await tick.evaluate((box) => box.scrollIntoView({ block: 'center' }))

  await record(page, 'sky-rows', async () => {
    await caption(page, 'Turn the forecast on')
    await click(page, tick)
    const cloud = page.locator('[data-sky="Cloud"]')
    await expect(cloud).toContainText('0 to 90%')
    await cloud.evaluate((row) => row.scrollIntoView({ block: 'center' }))
    await expect(page.locator('[data-sky="Seeing"]')).toContainText('poor to average')
    await caption(page, 'Cloud, transparency and seeing line up')
    await page.waitForTimeout(1500)
  })
})
