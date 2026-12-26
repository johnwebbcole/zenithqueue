import { expect, test } from 'vitest'
import { frameArcmin, pixelScale } from '../core/gear.js'
import { clearWindows, nightOf, trackTarget } from '../core/sky.js'
import { RIGS } from './gear.js'
import { TARGETS } from './targets.js'

/** @param {string} id */
const target = (id) => {
  const found = TARGETS.find((t) => t.id === id)
  if (!found) throw new Error(`no target ${id}`)
  return found
}

test('has 50 targets with unique ids and names', () => {
  expect(TARGETS).toHaveLength(50)
  expect(new Set(TARGETS.map((t) => t.id)).size).toBe(50)
  const names = TARGETS.flatMap((t) => t.names)
  expect(new Set(names).size).toBe(names.length)
})

test('every target has a name, a sky position and a size with the long side first', () => {
  const bad = TARGETS.filter(({ names, ra, dec, sizeArcmin: [long, short] }) => {
    const placed = ra >= 0 && ra < 360 && dec > -90 && dec < 90
    return !names[0] || !placed || !(short > 0 && long >= short && long <= 200)
  })
  expect(bad).toEqual([])
})

test('no target’s size is a guess', () => {
  expect(TARGETS.filter((t) => t.sizeSource === 'estimated').map((t) => t.id)).toEqual([])
})

test.each([
  ['m1', 83.633, 22.014],
  ['ngc2237', 97.98, 4.94],
  ['sh2-274', 112.261, 13.247],
])('%s sits at its published position', (id, ra, dec) => {
  expect(target(id).ra).toBeCloseTo(ra, 1)
  expect(target(id).dec).toBeCloseTo(dec, 1)
})

test('M76 has its full size, not the catalog’s bright core', () => {
  expect(target('m76').sizeArcmin).toEqual([2.7, 1.8])
})

test('each scope has at least three clear targets that suit it, every month', () => {
  const site = { name: 'Huntsville', lat: 34.7304, lon: -86.5861, elevM: 190, tz: 'America/Chicago' }
  /** @type {string[]} */
  const thin = []
  for (let month = 1; month <= 12; month++) {
    const night = nightOf(`2027-${String(month).padStart(2, '0')}-15`, site)
    if (!night) throw new Error('no darkness')
    const clear = TARGETS.filter((t) =>
      clearWindows(trackTarget(t, site, night.start, night.end), [], { minAltDeg: 30, marginDeg: 2 }).some(
        (w) => w.minutes >= 90,
      ),
    )
    for (const rig of RIGS) {
      const smallest = (250 * pixelScale(rig)) / 60
      const suited = clear.filter(({ sizeArcmin: [long] }) => long >= smallest && long <= frameArcmin(rig)[0])
      if (suited.length < 3) thin.push(`${rig.id} in month ${month}: ${suited.length}`)
    }
  }
  expect(thin).toEqual([])
})
