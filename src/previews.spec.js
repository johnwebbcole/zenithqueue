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

describe('what the server answered', () => {
  it('isn’t known before the first look', async () => {
    const { previews } = await start()
    expect(previews.server).toBe('asking')
  })
  it('isn’t shown before this device’s pictures are listed, so none saved is fetched', async () => {
    let listed = () => {}
    vi.mocked(imageSizes).mockReturnValue(new Promise((resolve) => (listed = () => resolve(sizes()))))
    const { checkOffered, previews } = await start()
    const looked = checkOffered()
    await new Promise((resolve) => setTimeout(resolve))
    expect(previews.offered).toBeNull()
    expect(previews.server).toBe('asking')
    listed()
    await looked
    expect(previews.offered).toEqual(noted)
    expect(previews.server).toBe('answered')
  })
  it('is unreachable with no connection', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('offline')
    })
    const { checkOffered, previews } = await start()
    await checkOffered()
    expect(previews.server).toBe('unreachable')
  })
  it.each([
    ['nothing there', new Response('', { status: 404 })],
    ['the app’s own page', new Response('<!doctype html>')],
  ])('answered, with no pack, when it sends %s', async (_, response) => {
    vi.stubGlobal('fetch', async () => response)
    const { checkOffered, previews } = await start()
    await checkOffered()
    expect(previews.offered).toBeNull()
    expect(previews.server).toBe('answered')
  })
})
