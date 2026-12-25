import { expect, test } from 'vitest'
import { frameArcmin, pixelScale } from './gear.js'
import { RIGS } from '../data/gear.js'

test.each([
  ['f10', 40, 27, 0.38],
  ['f4', 187, 125, 1.8],
])('%s frame and image scale match the design', (id, width, height, scale) => {
  const rig = RIGS.find((r) => r.id === id)
  if (!rig) throw new Error(`no rig ${id}`)
  const [w, h] = frameArcmin(rig)
  expect(Math.round(w)).toBe(width)
  expect(Math.round(h)).toBe(height)
  expect(pixelScale(rig)).toBeCloseTo(scale, 2)
})
