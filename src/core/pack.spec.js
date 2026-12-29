import { describe, expect, it } from 'vitest'
import {
  gearPreview,
  coversTurns,
  creditsFor,
  emptyText,
  missingFiles,
  packUpdate,
  pictureFrom,
  pictureSize,
  previewFor,
  shownPack,
  sizeText,
  toPack,
  withSignals,
} from './pack.js'
import { examplePack } from './fixtures/pack.js'
import { FILTERS, RIGS } from '../data/gear.js'
import { frameArcmin } from './gear.js'

const pack = /** @type {import('./pack.js').Pack} */ (toPack(examplePack))

describe('toPack', () => {
  it('reads a pack', () => {
    expect(Object.keys(pack.images)).toHaveLength(3)
  })
  it.each([null, '<!doctype html>', {}, { version: 2, images: {}, targets: {} }])('refuses %j', (value) => {
    expect(toPack(value)).toBeNull()
  })
  it.each(['https://elsewhere.example/a.webp', '../secret', 'images/../../a', '/images/a'])(
    'refuses a pack with an image at %s',
    (name) => {
      expect(toPack({ ...examplePack, images: { [name]: examplePack.images['images/neb-broad.webp'] } })).toBeNull()
    },
  )
})

describe('previewFor', () => {
  it('finds the image for a scope and filter', () => {
    const preview = previewFor(pack, 'neb', 'f4', 'l-extreme')
    expect(preview?.file).toBe('images/neb-hoo.webp')
    expect(preview?.image.kind).toBe('narrowband')
    expect(preview?.fallback).toBeUndefined()
  })
  it('gives the reason with a broadband stand-in', () => {
    const preview = previewFor(pack, 'south', 'f4', 'l-extreme')
    expect(preview?.image.kind).toBe('broadband')
    expect(preview?.fallback).toContain('-16°')
  })
  it('is null without a pack, a target, or that filter', () => {
    expect(previewFor(null, 'neb', 'f4', 'l-extreme')).toBeNull()
    expect(previewFor(pack, 'other', 'f4', 'l-extreme')).toBeNull()
    expect(previewFor(pack, 'neb', 'f4', 'dark')).toBeNull()
  })
})

describe('coverage', () => {
  const file = 'images/neb-hoo.webp'
  const withCovers = (/** @type {unknown} */ covers) =>
    /** @type {import('./pack.js').Pack} */ (
      toPack({ ...examplePack, images: { ...examplePack.images, [file]: { ...examplePack.images[file], covers } } })
    )
  /**
   * @param {import('./pack.js').Pack} from
   * @param {Map<string, number>} [sizes]
   */
  function covers(from, sizes) {
    return previewFor(from, 'neb', 'f4', 'l-extreme', sizes)?.image.covers
  }

  it('reads a pack with it and a pack without', () => {
    expect(covers(withCovers([50, 50]))).toEqual([50, 50])
    expect(covers(pack)).toBeUndefined()
    expect(previewFor(pack, 'neb', 'f4', 'l-extreme')?.file).toBe(file)
  })
  it.each(['wide', [50], [0, 50], [50, -1], [50, null]])('ignores %j', (value) => {
    expect(covers(withCovers(value))).toBeUndefined()
  })
  it('is not believed of a saved picture from an earlier pack', () => {
    expect(covers(withCovers([50, 50]), new Map([[file, 2999]]))).toBeUndefined()
    expect(covers(withCovers([50, 50]), new Map([[file, 3000]]))).toEqual([50, 50])
    expect(covers(withCovers([50, 50]), new Map())).toEqual([50, 50])
  })
})

describe('pictureSize', () => {
  const frame = /** @type {[number, number]} */ ([40, 30])
  it('fills the frame with a picture that says nothing', () => {
    expect(pictureSize(undefined, frame, frame)).toEqual({ width: 100, height: 100 })
  })
  it('puts a picture of only the frame in the middle of the square', () => {
    expect(pictureSize(undefined, frame, [50, 50])).toEqual({ width: 80, height: 60 })
  })
  it('lets a wide picture reach past the frame, and fill the square', () => {
    expect(pictureSize([50, 50], frame, frame)).toEqual({ width: 125, height: (100 * 50) / 30 })
    expect(pictureSize([50, 50], frame, [50, 50])).toEqual({ width: 100, height: 100 })
  })
})

describe('coversTurns', () => {
  const frame = /** @type {[number, number]} */ ([40, 30])
  it('is true only of a picture as wide as the frame’s diagonal', () => {
    expect(coversTurns([50, 50], frame)).toBe(true)
    expect(coversTurns([45, 45], frame)).toBe(false)
    expect(coversTurns(undefined, frame)).toBe(false)
  })
})

describe('withSignals', () => {
  const targets = /** @type {import('./target.js').Target[]} */ (
    /** @type {unknown} */ ([{ id: 'neb' }, { id: 'south' }, { id: 'other' }])
  )
  it('adds the measured brightness, and leaves the rest unknown', () => {
    const signals = { neb: { ha: 0.8, oiii: 0.2 }, gone: { ha: 1 } }
    expect(withSignals(targets, signals).map((t) => t.signal)).toEqual([{ ha: 0.8, oiii: 0.2 }, undefined, undefined])
  })
  it('changes nothing with no measurements', () => {
    expect(withSignals(targets, {})).toEqual(targets)
  })
})

describe('missingFiles', () => {
  it('is everything when nothing is saved', () => {
    expect(missingFiles(pack, new Map()).map(([name]) => name)).toEqual(Object.keys(pack.images))
  })
  it('leaves out what is saved, but not an image that has changed size', () => {
    const saved = new Map([
      ['images/neb-hoo.webp', 3000],
      ['images/neb-broad.webp', 1],
    ])
    expect(missingFiles(pack, saved)).toEqual([
      ['images/neb-broad.webp', 5000],
      ['images/south-broad.webp', 4000],
    ])
  })
})

describe('creditsFor', () => {
  it('gives each credit once, for the images shown', () => {
    const credits = creditsFor(pack, ['images/neb-broad.webp', 'images/south-broad.webp', 'images/gone.webp'])
    expect(credits).toEqual([
      {
        name: 'Made-up broadband survey',
        credit: 'Pictures by nobody.',
        license: 'ODbL 1.0',
        url: 'https://example.com/broad',
        licenseUrl: 'https://example.com/odbl',
      },
    ])
  })
})

describe('sizeText', () => {
  it.each([
    [15_400_000, '15 MB'],
    [2_345_000, '2.3 MB'],
    [4000, '0.1 MB'],
  ])('writes %d as %s', (bytes, text) => expect(sizeText(bytes)).toBe(text))
})

describe('packUpdate', () => {
  const all = new Map(Object.entries(pack.images).map(([name, { bytes = 0 }]) => [name, bytes]))
  const hoo = 'images/neb-hoo.webp'
  /** @param {(copy: any) => void} change  what differs in what the server now offers */
  const offered = (change) => {
    const copy = structuredClone(pack)
    change(copy)
    return copy
  }
  const noted = offered((copy) => (copy.images[hoo].gap = 'No data here.'))

  it('takes a pack that differs only in a note, with every image saved', () => {
    expect(packUpdate(pack, noted, all)).toBe(noted)
  })
  it('takes a note that has gone', () => {
    expect(packUpdate(noted, structuredClone(pack), all)).toEqual(pack)
  })
  it('leaves it for the button while an image is missing or has changed size', () => {
    expect(packUpdate(pack, noted, new Map([...all].slice(1)))).toBeNull()
    expect(packUpdate(pack, noted, new Map([...all, [hoo, 1]]))).toBeNull()
  })
  it('saves nothing on a device that never saved previews', () => {
    expect(packUpdate(null, noted, new Map())).toBeNull()
    expect(packUpdate(null, noted, all)).toBeNull()
  })
  it('keeps the saved one when nothing was fetched, or nothing differs', () => {
    expect(packUpdate(pack, null, all)).toBeNull()
    expect(packUpdate(pack, structuredClone(pack), all)).toBeNull()
  })
  it.each(
    /** @type {[string, (copy: any) => void][]} */ ([
      ['has nothing in it', (copy) => Object.assign(copy, { images: {}, targets: {} })],
      ['has lost a target', (copy) => delete copy.targets.south],
      ['has lost a picture of a target', (copy) => delete copy.targets.neb.previews['f4:l-pro']],
      ['names an image it doesn’t list', (copy) => delete copy.images[hoo]],
      ['has a target with no previews', (copy) => delete copy.targets.neb.previews],
      ['doesn’t say how big an image is', (copy) => delete copy.images[hoo].bytes],
      ['doesn’t name the images’ sources', (copy) => (copy.sources = {})],
    ]),
  )('keeps the saved one when the offered pack %s', (_, change) => {
    expect(packUpdate(pack, offered(change), all)).toBeNull()
  })
})

describe('previews for your own gear', () => {
  const [f10, f4] = /** @type {[import('./gear.js').Rig, import('./gear.js').Rig]} */ (/** @type {unknown} */ (RIGS))
  const lExtreme = /** @type {import('./gear.js').Filter} */ (FILTERS.find(({ id }) => id === 'l-extreme'))
  /** A scope of a given focal length, with the example camera. */
  const scope = (/** @type {number} */ focalMm) => ({ ...f10, id: `rig-${focalMm}`, focalMm })
  const image = (/** @type {[number, number] | undefined} */ covers) => ({
    kind: /** @type {const} */ ('narrowband'),
    source: 'narrow',
    credit: 'x',
    license: 'x',
    width: 10,
    height: 10,
    ...(covers && { covers }),
  })
  const pack = /** @type {import('./pack.js').Pack} */ ({
    version: 1,
    sources: {},
    images: { 'images/long.webp': image([49, 49]), 'images/short.webp': image([225, 225]) },
    targets: { a: { previews: { 'f10:l-extreme': 'images/long.webp', 'f4:l-extreme': 'images/short.webp' } } },
  })

  it('gives the example scopes their own pictures', () => {
    expect(gearPreview(pack, 'a', f10, lExtreme)).toEqual(previewFor(pack, 'a', 'f10', 'l-extreme'))
    expect(gearPreview(pack, 'a', f4, lExtreme)?.borrowed).toBeUndefined()
  })

  it('borrows the narrowest picture that holds a new frame', () => {
    // 3000 mm is narrower than the f/10 frame, 900 mm only fits in the wide picture.
    expect(gearPreview(pack, 'a', scope(3000), lExtreme)).toMatchObject({ file: 'images/long.webp', borrowed: true })
    expect(gearPreview(pack, 'a', scope(900), lExtreme)).toMatchObject({ file: 'images/short.webp', borrowed: true })
  })

  it('follows a changed focal length, though the id stays', () => {
    expect(gearPreview(pack, 'a', { ...f10, focalMm: 900 }, lExtreme)?.file).toBe('images/short.webp')
  })

  it('has none for a frame wider than every picture', () => {
    expect(gearPreview(pack, 'a', scope(100), lExtreme)).toBeNull()
  })

  it('goes by the lines a filter passes, not its id or name', () => {
    const own = { id: 'filter-1', name: 'My dual band', passes: /** @type {const} */ (['oiii', 'ha']) }
    expect(gearPreview(pack, 'a', f10, { ...own, passes: [...own.passes] })?.file).toBe('images/long.webp')
    expect(gearPreview(pack, 'a', f10, { ...lExtreme, passes: ['ha'] })).toBeNull()
  })

  it('takes a picture without a coverage as the frame it was made for', () => {
    const bare = { ...pack, images: { 'images/long.webp': image(undefined), 'images/short.webp': image(undefined) } }
    const [width, height] = frameArcmin(f4)
    expect(gearPreview(bare, 'a', scope(900), lExtreme)?.image.covers).toEqual([width, height])
  })
  it('borrows for your own scope with nothing saved', () => {
    expect(gearPreview(pack, 'a', scope(900), lExtreme, new Map())).toMatchObject({
      file: 'images/short.webp',
      borrowed: true,
    })
  })

  it('borrows a wider picture on this device over a narrower one that isn’t', () => {
    // Both pictures hold a 3000 mm frame. A download that stopped left only the wider one.
    const sizes = new Map([['images/short.webp', 1]])
    expect(gearPreview(pack, 'a', scope(3000), lExtreme, sizes)?.file).toBe('images/short.webp')
  })
})

describe('shownPack', () => {
  const offered = { ...pack, sources: {} }

  it('is the saved one where there is one', () => {
    expect(shownPack(pack, offered)).toBe(pack)
    expect(shownPack(pack, null)).toBe(pack)
  })
  it('is the offered one otherwise, and none without either', () => {
    expect(shownPack(null, offered)).toBe(offered)
    expect(shownPack(null, null)).toBeNull()
  })
})

describe('pictureFrom', () => {
  const preview = previewFor(pack, 'neb', 'f4', 'l-extreme')
  const base = '/app/'

  it('reads a picture on this device from it, never the network', () => {
    expect(pictureFrom(preview, true, base)).toEqual({ file: 'images/neb-hoo.webp' })
  })
  it('gives the address of one that isn’t saved', () => {
    expect(pictureFrom(preview, false, base)).toEqual({ url: '/app/previews/images/neb-hoo.webp' })
  })
  it('is nothing for a target with no picture', () => {
    expect(pictureFrom(null, false, base)).toBeNull()
  })
})

describe('emptyText', () => {
  it('says the pack has no picture, when there is a pack', () => {
    expect(emptyText(pack, 'answered')).toBe('No preview')
    expect(emptyText(pack, 'unreachable')).toBe('No preview')
  })
  it('says there is no connection, when neither pack can be had', () => {
    expect(emptyText(null, 'unreachable')).toBe('No connection, and this picture isn’t saved on this device.')
  })
  it('says nothing while still asking', () => {
    expect(emptyText(null, 'asking')).toBe('')
  })
  it('says no preview for a copy of the app built without pictures', () => {
    expect(emptyText(null, 'answered')).toBe('No preview')
  })
})
