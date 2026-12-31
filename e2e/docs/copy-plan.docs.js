import { expect, test } from '@playwright/test'
import { caption, click, exampleHzn, record } from './support.js'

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

test.use({ viewport: { width: 390, height: 660 }, permissions: ['clipboard-read', 'clipboard-write'] })

test('copy plan', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-08T16:00:00-06:00'))
  // Already backed up, with the scope chosen, so the movie starts at the plan.
  await page.addInitScript((saved) => {
    localStorage.setItem('zenithqueue.settings', saved)
    localStorage.setItem('zenithqueue.backup', JSON.stringify({ exported: '2027-01-01T18:00:00Z', settings: saved }))
    localStorage.setItem('zenithqueue.nights', '[{"date":"2027-01-08","rigId":"f4","seeing":"average"}]')
  }, settings)
  await page.goto('/#tonight')
  const heading = page.getByRole('heading', { name: 'Copy to the ASIAIR' })
  await heading.evaluate((title) => title.scrollIntoView())

  await record(page, 'copy-plan', async () => {
    const drop = page.getByLabel('Temperature drop overnight, °C')
    await caption(page, 'Enter the temperature drop you expect')
    await click(page, drop)
    await drop.fill('8')
    await drop.blur()
    await click(page, page.getByRole('button', { name: 'Copy plan' }))
    await caption(page, 'Copy the plan, then paste it into the ASIAIR')
    await page.getByRole('heading', { name: 'Checklist' }).evaluate((title) => title.scrollIntoView())
    await caption(page, 'Set the rest from the checklist')
    await page.waitForTimeout(1500)
  }, 0.74)

  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Name,RA,DEC,Angle')
})
