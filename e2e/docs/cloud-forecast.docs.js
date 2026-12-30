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

/** Made-up cloud for each evening from January 5, in percent, and a steady 5 °C. The weather service is never asked. */
const CLOUD = [10, 25, 85, 5, 60]
const FIRST = Date.parse('2027-01-05T00:00Z') / 1000
const time = Array.from({ length: 16 * 24 }, (_, i) => FIRST + i * 3600)
/** A day of cloud runs from noon to noon in Chicago, 18:00 in Greenwich. */
const cloudOn = (/** @type {number} */ hour) => CLOUD[Math.max(0, Math.floor((hour - 18) / 24))] ?? 50

test.use({ viewport: { width: 390, height: 460 } })

test('cloud-forecast', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-05T16:00:00-06:00'))
  // Already backed up, so the reminder doesn't take up the small screen.
  await page.addInitScript((saved) => {
    localStorage.setItem('zenithqueue.settings', saved)
    localStorage.setItem('zenithqueue.backup', JSON.stringify({ exported: '2027-01-01T18:00:00Z', settings: saved }))
  }, settings)
  await examplePreviews(page)
  await page.route('https://api.open-meteo.com/**', (route) =>
    route.fulfill({
      json: { hourly: { time, cloud_cover: time.map((_, i) => cloudOn(i)), temperature_2m: time.map(() => 5) } },
      headers: { 'access-control-allow-origin': '*' },
    }),
  )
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
  })

  await expect(page.getByRole('checkbox', { name: /Jan 6 25% cloud/ })).not.toBeChecked()
  await expect(page.getByRole('checkbox', { name: /Jan 7 85% cloud/ })).not.toBeChecked()
  await expect(page.getByRole('checkbox', { name: /Jan 8 5% cloud/ })).toBeChecked()
})
