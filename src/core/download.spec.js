import { describe, expect, it } from 'vitest'
import { downloadFiles } from './download.js'

/** @type {[string, number][]} */
const files = [
  ['a', 1],
  ['b', 2],
  ['c', 3],
]
const image = (/** @type {number} */ size) => new Blob(['x'.repeat(size)], { type: 'image/webp' })
const sizes = Object.fromEntries(files)

/** A store, and a server that answers with `answer`. */
const rig = (/** @type {(name: string) => Blob} */ answer = (name) => image(sizes[name] ?? 0)) => {
  /** @type {Map<string, Blob>} */
  const saved = new Map()
  /** @type {string[]} */
  const done = []
  return {
    saved,
    done,
    options: {
      fetchFile: async (/** @type {string} */ name) => answer(name),
      put: async (/** @type {string} */ name, /** @type {Blob} */ blob) => void saved.set(name, blob),
      onfile: (/** @type {string} */ name) => done.push(name),
      parallel: 1,
    },
  }
}

describe('downloadFiles', () => {
  it('saves every file and reports each', async () => {
    const { saved, done, options } = rig()
    await downloadFiles(files, options)
    expect([...saved.keys()]).toEqual(['a', 'b', 'c'])
    expect(done).toEqual(['a', 'b', 'c'])
  })

  it('stops at a failure and keeps what arrived', async () => {
    const { saved, options } = rig((name) => {
      if (name === 'b') throw new Error('connection lost')
      return image(sizes[name] ?? 0)
    })
    await expect(downloadFiles(files, options)).rejects.toThrow('connection lost')
    expect([...saved.keys()]).toEqual(['a'])
  })

  it('refuses a file cut short', async () => {
    const { saved, options } = rig(() => image(1))
    await expect(downloadFiles(files, options)).rejects.toThrow('b')
    expect([...saved.keys()]).toEqual(['a'])
  })

  it('refuses a page sent in place of an image', async () => {
    const { saved, options } = rig(() => new Blob(['<'], { type: 'text/html' }))
    await expect(downloadFiles(files, options)).rejects.toThrow('a')
    expect(saved.size).toBe(0)
  })

  it('lets the others in flight finish before failing', async () => {
    const { saved, options } = rig((name) => {
      if (name === 'a') throw new Error('lost')
      return image(sizes[name] ?? 0)
    })
    await expect(downloadFiles(files, { ...options, parallel: 2 })).rejects.toThrow('lost')
    expect([...saved.keys()]).toEqual(['b'])
  })
})
