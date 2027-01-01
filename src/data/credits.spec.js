import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { CATALOGS } from '../../scripts/target-catalogs.mjs'
import { STAR_SOURCE } from './brightStars.js'
import { CREDITS, PACK_DOWNLOAD, uncredited } from './credits.js'
import signals from './signals.json' with { type: 'json' }
import targetList from './targets.json' with { type: 'json' }
import { WMM_SOURCE } from './wmm.js'

/** @param {string} path  from the project's root */
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')

/** The ids the preview maker can write into a pack. */
const packSources = [...read('tools/previews/sources.py').matchAll(/^\s+id="([^"]+)"/gm)].map((m) => m[1] ?? '')

test('the preview maker’s sources are found, so that the next test means something', () => {
  expect(packSources).toEqual(['nsns', 'dss', 'panstarrs'])
})

test.each([
  ['the preview maker', packSources],
  ['the target list', targetList.sources],
  ['the measured brightness', [signals.source]],
  ['the bright star table', [STAR_SOURCE]],
  ['the compass correction', [WMM_SOURCE]],
  ['the cloud and temperature forecast', ['open-meteo', 'cams', 'eccc-seeing']],
  ['the catalogs the target list can be built from', Object.keys(CATALOGS)],
])('every source in %s is credited', (_, ids) => {
  expect(ids.length).toBeGreaterThan(0)
  expect(uncredited(ids)).toEqual([])
})

const packFile = new URL('../../tools/previews/pack/pack.json', import.meta.url)

// The pack isn't in git, so only a machine that has made one can look inside it.
test.skipIf(!existsSync(packFile))('every source in the pack made on this machine is credited', () => {
  const pack = JSON.parse(readFileSync(packFile, 'utf8'))
  const ids = Object.values(pack.images).map((image) => /** @type {{ source: string }} */ (image).source)
  expect(uncredited([...new Set(ids)])).toEqual([])
})

test('a source added without a credit is reported', () => {
  expect(uncredited(['nsns', 'sdss', 'legacy'])).toEqual(['sdss', 'legacy'])
})

test('every entry has a name, what it gives, a credit line, links, a license and the day it was read', () => {
  const secure = (/** @type {{ label: string, url: string }} */ link) => !!link.label && link.url.startsWith('https://')
  const bad = CREDITS.filter(
    (c) =>
      !(c.name && c.gives && c.credit.length && c.credit.every((line) => line.trim())) ||
      !(c.links.length && c.links.every(secure)) ||
      !(c.licenses.length && c.licenses.every(secure)) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(c.checked),
  )
  expect(bad.map((c) => c.id)).toEqual([])
  expect(new Set(CREDITS.map((c) => c.id)).size).toBe(CREDITS.length)
})

test('every package the app depends on is credited, with its notice', () => {
  const { dependencies } = JSON.parse(read('package.json'))
  // Svelte is a development dependency, but its runtime is built into the app.
  for (const name of [...Object.keys(dependencies), 'svelte']) {
    expect(CREDITS.find((c) => c.package === name)?.notice, name).toContain('Permission is hereby granted')
  }
})

test('the SDK’s own packages are credited with it, each with its copyright line', () => {
  // A build holds them only when it is published, which is too late to find one missing.
  const { notice = '', parts = [] } = CREDITS.find((c) => c.package === '@sentry/browser') ?? {}
  expect(parts.length).toBeGreaterThan(0)
  for (const name of ['@sentry/browser', ...parts]) {
    const [line] = /^Copyright .*$/m.exec(read(`node_modules/${name}/LICENSE`)) ?? []
    expect(notice, name).toContain(line)
  }
})

test.each([
  ['svelte', 'node_modules/svelte/LICENSE.md'],
  ['astronomy-engine', 'node_modules/astronomy-engine/esm/astronomy.js'],
  ['vite', 'node_modules/vite/LICENSE.md'],
])('%s’s copyright line is the installed package’s', (name, path) => {
  const notice = CREDITS.find((c) => c.package === name)?.notice ?? ''
  const holder = notice.split('\n')[0]?.replace('Copyright (c) ', '') ?? ''
  const [years = '', ...who] = holder.split(' ')
  const installed = read(path)
  expect(installed).toContain(`Copyright (c) ${years}`)
  expect(installed).toContain(who.join(' '))
})

test('a native build can’t be added until its Rust packages are credited', () => {
  expect(existsSync(new URL('../../src-tauri', import.meta.url))).toBe(false)
})

test('the pack’s download is a web address, or is left empty until there is one', () => {
  expect(PACK_DOWNLOAD).toMatch(/^(https:\/\/\S+)?$/)
})
