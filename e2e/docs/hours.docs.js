import { expect, test } from '@playwright/test'
import { caption, chooseFile, click, exampleHzn, record } from './support.js'

/** A city center and made-up trees. Never record a real site. */
const settings = JSON.stringify({
  site: { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' },
  horizon: {
    name: 'Example yard',
    points: exampleHzn()
      .toString()
      .split('\n')
      .map((line) => line.split(',').map(Number))
      .map(([az, alt]) => ({ az, alt })),
  },
})

/** Made-up hours, in the shape the Mac script writes. */
const hours = {
  name: 'zenithqueue-progress.json',
  mimeType: 'application/json',
  buffer: Buffer.from(
    JSON.stringify({
      app: 'zenithqueue-progress',
      format: 1,
      made: '2027-01-08T18:00:00.000Z',
      targets: { m31: { 'l-pro': 6.5 }, m76: { 'l-extreme': 3, 'antlia-hb-sii': 1.5 } },
      nights: [],
    }),
  ),
}

test.use({ viewport: { width: 390, height: 640 } })

test('hours', async ({ page }) => {
  // The same "tonight" whenever this is recorded.
  await page.clock.setFixedTime(new Date('2027-01-08T16:00:00-06:00'))
  await page.addInitScript((saved) => {
    localStorage.setItem('zenithqueue.settings', saved)
    localStorage.setItem('zenithqueue.backup', JSON.stringify({ exported: '2027-01-01T18:00:00Z', settings: saved }))
  }, settings)
  await page.goto('/#setup')
  const heading = page.getByRole('heading', { name: 'Collected hours' })
  // Room below, so the captions don't cover the section.
  await page.addStyleTag({ content: 'main { padding-bottom: 400px }' })
  await heading.evaluate((element) => element.scrollIntoView())
  const goal = page.getByLabel('Goal, in hours')

  await record(page, 'hours', async () => {
    await caption(page, 'Choose the file your Mac made')
    await chooseFile(page, page.getByText('Import hours'), hours)
    await caption(page, 'Each import replaces the last')
    // The target's page, without loading the preview pictures of the list.
    await page.evaluate(() => (location.hash = '#targets/m76'))
    await expect(goal).toBeVisible()
    await goal.evaluate((input) => input.closest('section')?.scrollIntoView())
    await caption(page, 'A target’s page has its hours')
    await click(page, goal)
    await goal.pressSequentially('10', { delay: 150 })
    await goal.press('Tab')
    await caption(page, 'Set a goal to see what is left')
  })

  await expect(page.getByText('5.5 h to go.')).toBeVisible()
})
