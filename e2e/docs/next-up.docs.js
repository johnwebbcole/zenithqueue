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

test.use({ viewport: { width: 390, height: 600 } })

test('next up', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-08T22:00:00-06:00'))
  await page.addInitScript((saved) => {
    localStorage.setItem('zenithqueue.settings', saved)
    localStorage.setItem('zenithqueue.nights', '[{"date":"2027-01-08","rigId":"f4","seeing":"average"}]')
  }, settings)
  await page.goto('/#next')
  const choices = page.getByRole('heading', { name: 'If you have to change' })
  await expect(choices).toBeVisible()

  await record(page, 'next-up', async () => {
    await caption(page, 'The current target and its time left')
    await choices.evaluate((title) => title.scrollIntoView())
    await caption(page, 'Tap another target to change to it')
    await click(page, page.getByRole('listitem').nth(1).getByRole('button'))
    await caption(page, 'Now it is current')
    await click(page, page.getByRole('button', { name: 'Undo' }))
    await caption(page, 'Undo goes back to the plan')
    await page.waitForTimeout(400)
  })

  await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0)
})
