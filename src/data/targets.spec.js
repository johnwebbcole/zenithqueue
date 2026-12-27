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

test('has about 300 targets with unique ids and names', () => {
  expect(TARGETS.length).toBeGreaterThanOrEqual(290)
  expect(TARGETS.length).toBeLessThanOrEqual(320)
  expect(new Set(TARGETS.map((t) => t.id)).size).toBe(TARGETS.length)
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
  // Lynds 1965, LBN 1033: the wings, whose 150' also reaches the head (#57).
  ['ic2177', 106.589, -11.079],
  // Sharpless and Frew agree. Acker’s catalog puts it 15' to the west.
  ['sh2-71', 285.5, 2.16],
])('%s sits at its published position', (id, ra, dec) => {
  expect(target(id).ra).toBeCloseTo(ra, 1)
  expect(target(id).dec).toBeCloseTo(dec, 1)
})

test('M76 has its full size, not the catalog’s bright core', () => {
  expect(target('m76').sizeArcmin).toEqual([2.7, 1.8])
})

test('no two targets of one type are within 1 arcminute of each other', () => {
  const close = TARGETS.flatMap((a, i) =>
    TARGETS.slice(i + 1)
      .filter((b) => a.type === b.type)
      .filter((b) => {
        const north = (a.dec - b.dec) * 60
        const east = (((a.ra - b.ra + 540) % 360) - 180) * Math.cos((a.dec * Math.PI) / 180) * 60
        return Math.hypot(north, east) < 1
      })
      .map((b) => `${a.id} and ${b.id}`),
  )
  expect(close).toEqual([])
})

test('has targets that favor southern skies', () => {
  expect(TARGETS.filter((t) => t.dec < -40).length).toBeGreaterThanOrEqual(20)
})

test('each scope has at least ten clear targets that suit it, every month', () => {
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
      if (suited.length < 10) thin.push(`${rig.id} in month ${month}: ${suited.length}`)
    }
  }
  expect(thin).toEqual([])
})
