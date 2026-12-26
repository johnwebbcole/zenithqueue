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

test.use({ viewport: { width: 390, height: 520 } })

test('tonight', async ({ page }) => {
  // The same "tonight" whenever this is recorded.
  await page.clock.setFixedTime(new Date('2027-01-08T16:00:00-06:00'))
  // Already backed up, so the reminder doesn't take up the small screen.
  await page.addInitScript((saved) => {
    localStorage.setItem('zenithqueue.settings', saved)
    localStorage.setItem('zenithqueue.backup', JSON.stringify({ exported: '2027-01-01T18:00:00Z', settings: saved }))
  }, settings)
  await page.goto('/#tonight')
  const seeing = page.getByRole('radio', { name: 'Steady' })
  await expect(seeing).toBeVisible()

  await record(page, 'tonight', async () => {
    await caption(page, 'A plan for each scope, one suggested')
    await click(page, page.getByText('Steady', { exact: true }))
    await caption(page, 'Mark the seeing: the suggestion may change')
    const setUp = page.getByRole('button', { name: 'Set up FLT 91 + 0.8x' })
    await setUp.evaluate((button) => button.scrollIntoView({ block: 'center' }))
    await caption(page, 'Choose either one')
    await click(page, setUp)
    await page.getByRole('button', { name: 'Change scope' }).evaluate((button) => button.scrollIntoView())
    await caption(page, 'Only that scope, against your trees')
    await page.waitForTimeout(1200)
  })

  await expect(page.getByRole('button', { name: 'Change scope' })).toBeVisible()
})
