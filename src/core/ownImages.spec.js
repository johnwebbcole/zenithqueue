import { describe, expect, it } from 'vitest'
import { shrunkSize } from './ownImages.js'

describe('shrunkSize', () => {
  it('brings the long side down and keeps the shape', () => {
    expect(shrunkSize(6248, 4176, 1600)).toEqual([1600, 1069])
    expect(shrunkSize(4176, 6248, 1600)).toEqual([1069, 1600])
  })
  it('never enlarges', () => {
    expect(shrunkSize(800, 600, 1600)).toEqual([800, 600])
  })
  it('keeps a sliver at least one pixel wide', () => {
    expect(shrunkSize(100_000, 10, 1600)).toEqual([1600, 1])
  })
})
