import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { copyPack, packAsset } from './preview-pack-plugin.mjs'

let root = ''
beforeEach(() => (root = mkdtempSync(join(tmpdir(), 'pack-'))))
afterEach(() => rmSync(root, { recursive: true }))

const makePack = () => {
  mkdirSync(join(root, 'pack/images'), { recursive: true })
  writeFileSync(join(root, 'pack/pack.json'), JSON.stringify({ version: 1, images: { 'images/a.webp': {} } }))
  writeFileSync(join(root, 'pack/images/a.webp'), 'abc')
  writeFileSync(join(root, 'pack/images/stray.webp'), 'not listed')
}

describe('packAsset', () => {
  it('adds each image’s size to pack.json', () => {
    makePack()
    const asset = packAsset(join(root, 'pack'), 'pack.json')
    expect(JSON.parse(String(asset?.body)).images['images/a.webp']).toEqual({ bytes: 3 })
    expect(asset?.type).toBe('application/json')
  })
  it('gives a listed image', () => {
    makePack()
    expect(String(packAsset(join(root, 'pack'), 'images/a.webp')?.body)).toBe('abc')
  })
  it.each(['images/stray.webp', '../pack/pack.json', 'images/gone.webp'])('has nothing for %s', (name) => {
    makePack()
    expect(packAsset(join(root, 'pack'), name)).toBeNull()
  })
  it('has nothing without a pack', () => {
    expect(packAsset(join(root, 'pack'), 'pack.json')).toBeNull()
  })
})

describe('copyPack', () => {
  it('copies pack.json and only the images it lists', () => {
    makePack()
    copyPack(join(root, 'pack'), join(root, 'out'))
    expect(JSON.parse(readFileSync(join(root, 'out/pack.json'), 'utf8')).images['images/a.webp']).toEqual({ bytes: 3 })
    expect(existsSync(join(root, 'out/images/a.webp'))).toBe(true)
    expect(existsSync(join(root, 'out/images/stray.webp'))).toBe(false)
  })
  it('does nothing without a pack', () => {
    copyPack(join(root, 'pack'), join(root, 'out'))
    expect(existsSync(join(root, 'out'))).toBe(false)
  })
})
