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

/** Next up on the night of January 8, with the FLT 91 set up. */
async function open(/** @type {import('@playwright/test').Page} */ page, time = '2027-01-08T22:00:00-06:00') {
  await page.clock.setFixedTime(new Date(time))
  await page.addInitScript((saved) => {
    localStorage.setItem('zenithqueue.settings', saved)
    localStorage.setItem('zenithqueue.nights', '[{"date":"2027-01-08","rigId":"f4","seeing":"average"}]')
  }, settings)
  await page.goto('/#next')
}

test('next up', async ({ page }) => {
  await open(page)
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

test('replan', async ({ page }) => {
  // Late enough that the plan can't go back to the target it had.
  await open(page, '2027-01-09T01:30:00-06:00')
  const other = page.getByRole('listitem').nth(1).getByRole('button')
  // Changing target has a movie of its own.
  await other.click()
  await expect(page.getByText('chosen by hand')).toBeVisible()

  await record(page, 'replan', async () => {
    await caption(page, 'After clouds, you changed target')
    await click(page, page.getByRole('button', { name: 'Replan from now' }))
    await page.getByRole('heading', { name: 'Replanned at' }).evaluate((title) => title.scrollIntoView())
    await caption(page, 'The rest of the night, and what changed')
    await click(page, page.getByRole('button', { name: 'Undo replan' }))
    await caption(page, 'Undo brings the earlier plan back')
  })

  await expect(page.getByText('Replanned at')).toHaveCount(0)
})

test('hit the trees', async ({ page }) => {
  // Late enough that the current target is low, where trees are.
  await open(page, '2027-01-09T03:05:00-06:00')
  const hit = page.getByRole('button', { name: 'Hit the trees' })
  await expect(hit).toBeVisible()

  await record(page, 'hit-the-trees', async () => {
    await caption(page, 'The target fades into branches')
    await click(page, hit)
    await page.getByRole('button', { name: 'Undo' }).evaluate((undo) => undo.scrollIntoView({ block: 'center' }))
    await caption(page, 'The trees are raised, and the plan follows')
    await click(page, page.getByRole('button', { name: 'Undo' }))
    await caption(page, 'Undo puts the tree line back')
  })

  await expect(page.getByText('Trees raised to')).toHaveCount(0)
})
