import { expect, test } from '@playwright/test'
import { caption, click, record } from './support.js'

/** A city center. Never record a real site. */
const settings = JSON.stringify({
  site: { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' },
  horizons: [],
  horizonId: null,
  rigs: [],
  filters: [],
})

const scope = {
  name: '80 mm f/6',
  focalMm: 480,
  apertureMm: 80,
  camera: 'ASI533MC Pro',
  wPx: 3008,
  hPx: 3008,
  pixelUm: 3.76,
}

test.use({
  viewport: { width: 390, height: 520 },
  launchOptions: { args: ['--enable-features=WebMCP'] },
})

test('ai-agent', async ({ page }) => {
  await page.addInitScript((saved) => {
    localStorage.setItem('zenithqueue.settings', saved)
    localStorage.setItem('zenithqueue.backup', JSON.stringify({ exported: '2027-01-01T18:00:00Z', settings: saved }))
  }, settings)
  await page.goto('/#setup')
  const heading = page.getByRole('heading', { name: 'AI agents' })
  await heading.evaluate((element) => element.scrollIntoView())

  await record(page, 'ai-agent', async () => {
    await caption(page, 'Off until you turn it on')
    await click(page, page.getByRole('checkbox', { name: 'Let an AI agent use this app' }))
    await caption(page, 'Then ask your agent to add your scope')
    // Tonight is a plainer page than Horizon, which keeps the recording small. The notice is on every screen.
    await page.evaluate(() => (location.hash = '#tonight'))
    // Stands in for the agent, which a recording can't run: it uses the tool through the browser as one would.
    await page.evaluate(async (input) => {
      const { modelContext } = /** @type {any} */ (document)
      const tools = await modelContext.getTools()
      await modelContext.executeTool(tools.find((/** @type {{ name: string }} */ { name }) => name === 'save_scope'), input)
    }, scope)
    await caption(page, 'Each change says so')
    await click(page, page.getByRole('button', { name: /^Undo/ }))
    await caption(page, 'Undo takes it back')
  }, 0.8)

  await expect(page.getByText('needs your tree line, a scope and a filter.')).toBeVisible()
})
