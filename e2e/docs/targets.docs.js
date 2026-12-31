import { expect, test } from '@playwright/test'
import { caption, click, exampleHzn, examplePreviews, record } from './support.js'

/** A city center and a made-up tree line. Never record a real site. */
const settings = {
  site: { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' },
  horizon: {
    name: 'Example yard',
    points: exampleHzn()
      .toString()
      .split('\n')
      .map((line) => {
        const [az, alt] = line.split(',').map(Number)
        return { az, alt }
      }),
  },
}

/** Already backed up, so the reminder doesn't take up the small screen. */
const setUp = (/** @type {string} */ saved) => {
  localStorage.setItem('zenithqueue.settings', saved)
  localStorage.setItem('zenithqueue.backup', JSON.stringify({ exported: '2027-01-01T18:00:00Z', settings: saved }))
}

test.use({ viewport: { width: 390, height: 640 } })

test('targets', async ({ page }) => {
  // The same "tonight" whenever this is recorded.
  await page.clock.setFixedTime(new Date('2027-01-08T16:00:00-06:00'))
  await page.addInitScript(setUp, JSON.stringify(settings))
  await examplePreviews(page)
  // Next up is nearly empty, which keeps the first frames small.
  await page.goto('/#next')
  const link = page.getByRole('link', { name: 'Targets' })
  await expect(link).toBeVisible()
  const list = page.locator('main > ul')

  await record(page, 'targets', async () => {
    await click(page, link)
    await caption(page, 'Clear of trees and moon, best first')
    await click(page, page.getByRole('button', { name: /^Save pictures/ }))
    await caption(page, 'Save them for use without a connection')
    // Far enough that the caption covers none of the parts.
    await page.mouse.wheel(0, 480)
    await click(page, page.getByRole('button', { name: /^Score/ }).first())
    await caption(page, 'Tap a score for its parts')
    await page.mouse.wheel(0, -480)
    const name = page.getByRole('searchbox', { name: 'Name' })
    await click(page, name)
    await name.pressSequentially('m31', { delay: 150 })
    await caption(page, 'Find one by name')
  })

  await expect(list.getByRole('heading')).toHaveText(['Andromeda Galaxy'])
})

test('target-detail', async ({ page }) => {
  // Short enough to keep the GIF under its size limit, with the captions below the chart.
  await page.setViewportSize({ width: 390, height: 600 })
  await page.clock.setFixedTime(new Date('2027-01-08T16:00:00-06:00'))
  await page.addInitScript(setUp, JSON.stringify(settings))
  await examplePreviews(page)
  await page.goto('/#targets')
  const name = page.getByRole('link', { name: 'Jellyfish Nebula' })
  await name.evaluate((link) => link.scrollIntoView({ block: 'center' }))
  const chart = page.getByRole('img', { name: /Altitude of/ })

  await record(page, 'target-detail', async () => {
    await caption(page, 'Tap a target to see its night')
    await click(page, name)
    await expect(chart).toBeVisible()
    // Clear of the chart, and high enough that the caption covers none of it.
    await page.mouse.move(370, 90, { steps: 4 })
    await caption(page, 'Change the scope or night here')
    await chart.evaluate((drawing) => drawing.scrollIntoView())
    await caption(page, 'Green is the trees in its direction')
    await caption(page, 'Thick orange is clear, until it meets the trees')
  }, 0.9)

  await expect(page).toHaveURL(/#targets\/ic443$/)
})
