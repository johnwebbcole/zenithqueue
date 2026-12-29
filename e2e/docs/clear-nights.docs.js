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

test.use({ viewport: { width: 390, height: 640 }, permissions: ['clipboard-read', 'clipboard-write'] })

test('clear-nights', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-05T16:00:00-06:00'))
  // Already backed up, so the reminder doesn't take up the small screen.
  await page.addInitScript((saved) => {
    localStorage.setItem('zenithqueue.settings', saved)
    localStorage.setItem('zenithqueue.backup', JSON.stringify({ exported: '2027-01-01T18:00:00Z', settings: saved }))
  }, settings)
  await examplePreviews(page)
  await page.goto('/#targets?scope=f4')
  const start = page.getByRole('button', { name: 'Several nights' })
  await expect(start).toBeVisible()

  await record(page, 'clear-nights', async () => {
    await click(page, start)
    await caption(page, 'Up to 14 nights')
    await click(page, page.getByRole('checkbox', { name: /Jan 7/ }))
    await caption(page, 'Untick the cloudy ones')
    const name = page.getByRole('link', { name: 'Rosette Nebula', exact: true })
    await name.evaluate((link) => link.scrollIntoView({ block: 'center' }))
    await caption(page, 'Hours in all, and on each night')
    await click(page, name)
    const heading = page.getByRole('heading', { name: 'Shoot this' })
    await heading.evaluate((title) => title.scrollIntoView())
    await click(page, page.getByRole('button', { name: 'Copy shot list' }))
    await caption(page, 'One shot list for every night')
  })

  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('on 4 of 4 nights')
})
