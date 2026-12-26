import { expect, test } from 'vitest'
import { exportGear } from './export-gear.mjs'

test('gives the preview maker each frame and wheel', () => {
  const { rigs, hbPerHa } = exportGear()
  expect(rigs.map((rig) => rig.id)).toEqual(['f10', 'f4'])
  expect(rigs[1]?.frameArcmin[0]).toBeCloseTo(187, 0)
  expect(rigs[0]?.frameArcmin[1]).toBeCloseTo(26.6, 1)
  expect(rigs[0]?.filters.find((filter) => filter.id === 'l-extreme')?.passes).toEqual(['ha', 'oiii'])
  expect(hbPerHa).toBeGreaterThan(0)
})
