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

test.use({ viewport: { width: 390, height: 560 }, permissions: ['clipboard-read', 'clipboard-write'] })

test('shoot-this', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-08T16:00:00-06:00'))
  // Already backed up, so the reminder doesn't take up the small screen.
  await page.addInitScript((saved) => {
    localStorage.setItem('zenithqueue.settings', saved)
    localStorage.setItem('zenithqueue.backup', JSON.stringify({ exported: '2027-01-01T18:00:00Z', settings: saved }))
  }, settings)
  await examplePreviews(page)
  await page.goto('/#targets/ngc2237?scope=f4')
  const heading = page.getByRole('heading', { name: 'Shoot this' })
  await heading.evaluate((title) => title.scrollIntoView())

  await record(page, 'shoot-this', async () => {
    await caption(page, 'When to start and stop, the filter and the frames')
    await click(page, page.getByRole('button', { name: 'Copy for the ASIAIR' }))
    await caption(page, 'Paste its name and position into the ASIAIR')
    await click(page, page.getByRole('button', { name: 'Copy shot list' }))
    await caption(page, 'Or copy everything for your notes')
  })

  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Exposure: 300 s × 62 frames')
})
