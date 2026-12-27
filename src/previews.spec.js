import { beforeEach, describe, expect, it, vi } from 'vitest'
import { examplePack } from './core/fixtures/pack.js'
import { imageSizes, readPack, writePack } from './packStore.js'

vi.mock('./packStore.js', () => ({
  imageSizes: vi.fn(),
  readPack: vi.fn(),
  removeImage: vi.fn(),
  writeImage: vi.fn(),
  writePack: vi.fn(),
}))

const noted = { ...examplePack, targets: { ...examplePack.targets, neb: { ...examplePack.targets.neb, fallback: 'New.' } } }
const sizes = () => new Map(Object.entries(examplePack.images).map(([name, { bytes }]) => [name, bytes]))
const serve = (/** @type {unknown} */ pack) =>
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify(pack)))

/** The store as the app starts it: empty, with nothing read yet. */
const start = () => import('./previews.svelte.js')

beforeEach(() => {
  vi.resetModules()
  vi.resetAllMocks()
  vi.mocked(readPack).mockResolvedValue(examplePack)
  vi.mocked(imageSizes).mockResolvedValue(sizes())
  serve(noted)
})

describe('checkOffered', () => {
  it('saves a changed pack.json, after waiting for the saved one to be read', async () => {
    const { checkOffered, previews } = await start()
    await checkOffered()
    expect(writePack).toHaveBeenCalledExactlyOnceWith(noted)
    expect(previews.saved).toEqual(noted)
  })
  it('saves nothing on a device that never saved previews', async () => {
    vi.mocked(readPack).mockResolvedValue(undefined)
    vi.mocked(imageSizes).mockResolvedValue(new Map())
    const { checkOffered, previews } = await start()
    await checkOffered()
    expect(writePack).not.toHaveBeenCalled()
    expect(previews.saved).toBeNull()
  })
  it('keeps the saved one when the pack can’t be fetched', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('offline')
    })
    const { checkOffered, previews } = await start()
    await checkOffered()
    expect(writePack).not.toHaveBeenCalled()
    expect(previews.saved).toEqual(examplePack)
  })
  it('keeps the saved one when the new one can’t be written', async () => {
    vi.mocked(writePack).mockRejectedValue(new Error('full'))
    const { checkOffered, previews } = await start()
    await checkOffered()
    expect(previews.saved).toEqual(examplePack)
  })
})
