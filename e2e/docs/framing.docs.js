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

// Tall enough for the whole frame and Forget it at once, so the frame is seen turning back.
test.use({ viewport: { width: 390, height: 900 } })

test('framing', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-08T16:00:00-06:00'))
  // Already backed up, with the wider scope chosen.
  await page.addInitScript((saved) => {
    if (localStorage.getItem('zenithqueue.settings')) return
    localStorage.setItem('zenithqueue.settings', saved)
    localStorage.setItem('zenithqueue.backup', JSON.stringify({ exported: '2027-01-01T18:00:00Z', settings: saved }))
    localStorage.setItem('zenithqueue.nights', '[{"date":"2027-01-08","rigId":"f4","seeing":"average"}]')
  }, settings)
  await examplePreviews(page)
  await page.goto('/#targets')
  await page.getByRole('button', { name: /^Save pictures/ }).click()
  await expect(page.getByText('Saved: the previews work offline.')).toBeVisible()
  await page.goto('/#targets/m31')
  // The picture is fetched only once its box nears the screen, so scroll there before waiting for it.
  await page.locator('.frame').evaluate((picture) => picture.scrollIntoView())
  await expect(page.locator('.frame img')).toBeVisible()
  const slider = page.getByRole('slider')

  await record(page, 'framing', async () => {
    await caption(page, 'The frame starts along the target’s long side')
    const box = await slider.boundingBox()
    if (!box) throw new Error('No slider')
    const y = box.y + box.height / 2
    // The thumb at 125 of 179 degrees.
    await page.mouse.move(box.x + box.width * 0.7, y, { steps: 3 })
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.25, y, { steps: 8 })
    await page.mouse.up()
    await caption(page, 'Turn it, and the angle is kept for this scope')
    await click(page, page.getByRole('button', { name: 'Forget it' }))
    await caption(page, 'Or go back to the suggested angle')
  })

  await expect(slider).toHaveValue('125')
  // Nothing scrolls after the click, so this is what was on screen when the frame turned back.
  await expect(page.locator('.frame')).toBeInViewport({ ratio: 1 })
})
