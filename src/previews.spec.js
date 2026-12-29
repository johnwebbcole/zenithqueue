import { beforeEach, describe, expect, it, vi } from 'vitest'
import { examplePack } from './core/fixtures/pack.js'
import { scoreTarget } from './core/score.js'
import { FILTERS, RIGS } from './data/gear.js'
import signals from './data/signals.json' with { type: 'json' }
import { TARGETS } from './data/targets.js'
import { askToKeep } from './platform/persist.js'
import { imageSizes, readPack, writeImage, writePack } from './packStore.js'

vi.mock('./platform/persist.js', () => ({ askToKeep: vi.fn(), isKept: vi.fn() }))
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

describe('savePreviews', () => {
  /** The pack from the server, and each of its images whole. */
  const serveAll = () =>
    vi.stubGlobal('fetch', async (/** @type {string} */ url) => {
      const bytes = Object.entries(examplePack.images).find(([name]) => url.endsWith(name))?.[1].bytes
      if (bytes === undefined) return new Response(JSON.stringify(examplePack))
      return new Response(new Blob([new Uint8Array(bytes)], { type: 'image/webp' }))
    })

  beforeEach(() => {
    vi.mocked(imageSizes).mockResolvedValue(new Map())
    vi.mocked(writePack).mockResolvedValue(undefined)
    vi.mocked(writeImage).mockResolvedValue(undefined)
    serveAll()
  })

  const save = async () => {
    const { savePreviews, previews } = await start()
    await savePreviews()
    return previews
  }

  it('asks the browser to keep the data as it starts', async () => {
    const previews = await save()
    expect(previews.status).toBe('idle')
    expect(askToKeep).toHaveBeenCalledOnce()
  })
  it('says the connection stopped it', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('offline')
    })
    const previews = await save()
    expect([previews.status, previews.failure]).toEqual(['failed', 'connection'])
  })
  it.each([
    ['full', 'QuotaExceededError'],
    ['refused', 'UnknownError'],
  ])('says storage is %s when an image can’t be written', async (failure, name) => {
    vi.mocked(writeImage).mockRejectedValue(new DOMException('', name))
    const previews = await save()
    expect([previews.status, previews.failure]).toEqual(['failed', failure])
  })
  it('says storage is refused when pack.json can’t be written', async () => {
    vi.mocked(writePack).mockRejectedValue(new DOMException('', 'InvalidStateError'))
    const previews = await save()
    expect([previews.status, previews.failure]).toEqual(['failed', 'refused'])
  })
})

describe('targets', () => {
  const measured = /** @type {Record<string, object>} */ (signals.targets)
  const unmeasured = TARGETS.find(({ id }) => !(id in measured))?.id ?? ''

  /** A pack whose brightness is not the app's own, such as an older one. */
  const other = {
    ...examplePack,
    targets: {
      ic1805: { previews: {}, signal: { ha: 0.01, oiii: 0.01, sii: 0.01 } },
      [unmeasured]: { previews: {}, signal: { ha: 1, oiii: 1, sii: 1 } },
    },
  }

  /** Each target's signal points for one scope and filter, with this pack saved and offered. */
  const scores = async (/** @type {unknown} */ pack) => {
    vi.resetModules()
    vi.mocked(readPack).mockResolvedValue(pack)
    serve(pack)
    const { checkOffered, targets } = await start()
    await checkOffered()
    const rig = /** @type {import('./core/gear.js').Rig} */ (RIGS[0])
    const filter = /** @type {import('./core/gear.js').Filter} */ (FILTERS.find(({ id }) => id === 'l-extreme'))
    return targets().map((target) => {
      const { parts, rated } = scoreTarget(target, [], rig, filter)
      return { id: target.id, signal: parts.signal, rated }
    })
  }

  it('comes with the app’s brightness before anything is saved', async () => {
    const { targets } = await start()
    expect(targets().find(({ id }) => id === 'ic1805')?.signal).toEqual(measured.ic1805)
  })
  it('scores the same with no pack, a current one and an old one', async () => {
    const none = await scores(undefined)
    expect(await scores({ ...examplePack, targets: signals.targets })).toEqual(none)
    expect(await scores(other)).toEqual(none)
  })
  it('leaves a target with no measurement not rated', async () => {
    const all = await scores(other)
    expect(all.find(({ id }) => id === unmeasured)).toEqual({ id: unmeasured, signal: 12.5, rated: false })
  })
})
