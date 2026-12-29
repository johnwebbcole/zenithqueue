import { expect, test, vi } from 'vitest'
import { saveFile } from './platform/saveFile.js'

// The state reads what is saved on this device as soon as it is imported.
vi.hoisted(() => vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} }))
vi.mock('./platform/saveFile.js', () => ({ saveFile: vi.fn() }))

const { exportSettings } = await import('./backup.svelte.js')
const { backup } = await import('./state.svelte.js')

test('backing out of saving the settings records no backup', async () => {
  vi.mocked(saveFile).mockResolvedValueOnce(false)
  await exportSettings()
  expect(backup.record?.exported ?? null).toBeNull()
})

test('records the backup once the file is handed over', async () => {
  vi.mocked(saveFile).mockResolvedValueOnce(true)
  await exportSettings()
  expect(backup.record?.exported).toEqual(expect.any(String))
  expect(vi.mocked(saveFile).mock.lastCall?.[0].name).toMatch(/^zenithqueue-.*\.zenithqueue\.json$/)
})
