import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { parseProgress } from '../src/core/progress.js'
import { run } from './progress.mjs'

/** Made-up coordinates, in each form a header writes them. None of it may leave the folder. */
const SITE = {
  SITELAT: 12.345678,
  SITELONG: -65.432198,
  SITEELEV: 777.25,
  OBSGEO_B: 12.345678,
  OBSGEO_L: -65.432198,
  'LAT-OBS': '+12 20 44',
  'LONG-OBS': '-65 25 56',
}
const SECRETS = ['12.345', '65.432', '777.25', '12 20 44', '65 25 56', 'SITE']

/**
 * A made-up FITS file: header cards padded to 2880-byte blocks, then a little data. The coordinates
 * sit before and after the cards that are read, with enough filling to need a second block.
 */
const fits = (/** @type {Record<string, string | number>} */ cards) => {
  const filling = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`PAD${i}`, i]))
  const lines = Object.entries({ SIMPLE: 'T', ...SITE, ...filling, ...cards }).map(([key, value]) => {
    const written = key === 'SIMPLE' || typeof value === 'number' ? String(value) : `'${value}'`
    return `${key.padEnd(8)}= ${written}`.padEnd(80)
  })
  const text = [...lines, 'END'.padEnd(80)].join('')
  return text.padEnd(Math.ceil(text.length / 2880) * 2880) + 'data'.repeat(100)
}

const light = (/** @type {string} */ object, /** @type {string} */ time) =>
  fits({ IMAGETYP: 'Light', OBJECT: object, FILTER: 'L-eXtreme', EXPTIME: 300, 'DATE-OBS': time })

let root = ''
let images = ''
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'zq-progress-'))
  images = join(root, 'images')
  await mkdir(images)
})
afterEach(() => rm(root, { recursive: true, force: true }))

const put = async (/** @type {string} */ path, /** @type {string} */ text) => {
  await mkdir(dirname(join(images, path)), { recursive: true })
  await writeFile(join(images, path), text)
}

/** Every file in the folder, with what it holds and when it last changed. */
const snapshot = async () => {
  const names = (await readdir(images, { recursive: true })).toSorted()
  return Promise.all(
    names.map(async (name) => {
      const info = await stat(join(images, name))
      const hash = info.isFile() ? createHash('sha256').update(await readFile(join(images, name))).digest('hex') : ''
      return [name, info.mtimeMs, hash]
    }),
  )
}

const go = async (/** @type {string[]} */ args) => {
  /** @type {string[]} */
  const lines = []
  const code = await run(args, {
    cwd: root,
    log: (line) => lines.push(line),
    now: new Date('2027-01-10T12:00:00Z'),
    timeZone: 'America/Chicago',
  })
  return { code, printed: lines.join('\n') }
}

const written = () => readFile(join(root, 'zenithqueue-progress.json'), 'utf8')

test('totals a folder, without changing it or letting the site out', async () => {
  await put('Light/M 76/a.fit', light('M 76', '2027-01-09T05:58:00.000'))
  await put('Light/M 76/b.FITS', light('NGC650', '2027-01-09T06:03:00.000'))
  await put('copy/a.fit', light('M 76', '2027-01-09T05:58:00.000'))
  await put('Light/odd/c.fit', light('My comet', '2027-01-09T07:00:00.000'))
  await put('Dark/Dark_300s.fit', fits({ IMAGETYP: 'Dark', EXPTIME: 300 }))
  await put('broken.fit', 'SIMPLE  = T'.padEnd(80) + "SITELAT = '12.345678'".padEnd(80))
  await put('Light/M 76/a_thumb.jpg', 'picture')
  await put('Light/M 76/._a.fit', 'macOS leftovers')
  await symlink(join(images, 'Light'), join(images, 'again'))
  const before = await snapshot()

  const { code, printed } = await go(['images'])

  expect(code).toBe(0)
  expect(await snapshot()).toEqual(before)
  const { progress } = parseProgress(await written())
  expect(progress?.targets).toEqual({ m76: { 'l-extreme': 600 / 3600 } })
  expect(printed).toContain('Little Dumbbell Nebula: 0.1 h')
  expect(printed).toContain('“My comet”: 1 frame')
  expect(printed).toContain('1 file, dark, flat or bias: Dark/Dark_300s.fit')
  expect(printed).toContain('1 file, not a readable FITS header: broken.fit')
  expect(printed).toContain('1 file, a repeat of a frame already counted: Light/M 76/a.fit')
  expect(printed).toContain('1 file, a link, not followed: again')
  expect(printed).toContain('Ignored 1 file that isn’t a FITS image.')
  const all = printed + (await written())
  for (const secret of SECRETS) expect(all).not.toContain(secret)
})

test('says which filter names aren’t examples, and lists their hours under them', async () => {
  await put('a.fit', fits({ IMAGETYP: 'Light', OBJECT: 'M 76', FILTER: 'My Ha', EXPTIME: 300 }))
  const { printed } = await go(['images'])
  expect(printed).toContain('Names that aren’t example filters, listed as written: My Ha')
  expect(printed).toContain('The app shows them under your filter of that name, if you have one.')
  expect(parseProgress(await written()).progress?.targets).toEqual({ m76: { 'My Ha': 300 / 3600 } })
})

test('writes no file when there are no light frames', async () => {
  await put('Dark_1.fit', fits({ IMAGETYP: 'Dark', EXPTIME: 300 }))
  const { code, printed } = await go(['images'])
  expect(code).toBe(1)
  expect(printed).toContain('No light frames found. Nothing was written.')
  await expect(written()).rejects.toThrow()
})

test('replaces an earlier hours file, but no other file', async () => {
  await put('a.fit', light('M 76', '2027-01-09T05:58:00.000'))
  expect((await go(['images', '--out', 'hours.json'])).code).toBe(0)
  expect((await go(['images', '--out', 'hours.json'])).code).toBe(0)
  await writeFile(join(root, 'notes.txt'), 'keep me')
  const { code, printed } = await go(['images', '--out', 'notes.txt'])
  expect(code).toBe(1)
  expect(printed).toContain('left alone')
  expect(await readFile(join(root, 'notes.txt'), 'utf8')).toBe('keep me')
})

test('writes nothing inside the image folder', async () => {
  await put('a.fit', light('M 76', '2027-01-09T05:58:00.000'))
  const before = await snapshot()
  for (const out of ['images/hours.json', 'images/a.fit']) {
    const { code, printed } = await go(['images', '--out', out])
    expect(code).toBe(1)
    expect(printed).toContain('can’t be inside the image folder')
  }
  expect(await snapshot()).toEqual(before)
})

test.each([[[]], [['a', 'b']], [['images', '--out']]])('says how to use it, given %o', async (args) => {
  const { code, printed } = await go(args)
  expect(code).toBe(1)
  expect(printed).toContain('Usage:')
})

test('says when there is no such folder', async () => {
  const { code, printed } = await go(['nowhere'])
  expect(code).toBe(1)
  expect(printed).toContain('No folder at')
})
