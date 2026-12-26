import { describe, expect, it } from 'vitest'
import { creditsFor, missingFiles, previewFor, sizeText, toPack, withSignals } from './pack.js'
import { examplePack } from './fixtures/pack.js'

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

describe('withSignals', () => {
  const targets = /** @type {import('./target.js').Target[]} */ (
    /** @type {unknown} */ ([{ id: 'neb' }, { id: 'south' }, { id: 'other' }])
  )
  it('adds the measured brightness, and leaves the rest unknown', () => {
    expect(withSignals(targets, pack).map((t) => t.signal)).toEqual([{ ha: 0.8, oiii: 0.2 }, undefined, undefined])
  })
  it('changes nothing without a pack', () => {
    expect(withSignals(targets, null)).toBe(targets)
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
