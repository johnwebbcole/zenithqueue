import { describe, expect, it } from 'vitest'
import { fromStored, storedSize, toStored } from './storedImage.js'

const bytes = new Uint8Array([82, 73, 70, 70, 0, 255])
const blob = () => new Blob([bytes], { type: 'image/webp' })
const read = async (/** @type {Blob | undefined} */ image) =>
  image && { type: image.type, bytes: [...new Uint8Array(await image.arrayBuffer())] }

describe('a stored image', () => {
  it('holds no Blob, which some browsers refuse to store', async () => {
    const stored = await toStored(blob())
    expect(stored.data).toBeInstanceOf(ArrayBuffer)
    expect(stored.type).toBe('image/webp')
  })
  it('reads back with its type and bytes', async () => {
    const stored = structuredClone(await toStored(blob()))
    expect(await read(fromStored(stored))).toEqual({ type: 'image/webp', bytes: [...bytes] })
  })
  it('still reads when it was saved as a Blob', async () => {
    expect(await read(fromStored(blob()))).toEqual({ type: 'image/webp', bytes: [...bytes] })
  })
  it('is the same size in both forms', async () => {
    expect(storedSize(await toStored(blob()))).toBe(6)
    expect(storedSize(blob())).toBe(6)
  })
  it.each([undefined, null, 'text', {}, { type: 'image/webp' }])('reads nothing from %j', (value) => {
    expect(fromStored(value)).toBeUndefined()
    expect(storedSize(value)).toBe(0)
  })
})
