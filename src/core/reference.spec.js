// The app's times against Astropy's, which shares no code with them (D-37).
// The saved answers come from scripts/reference-windows.py. Never edit them by hand.
import { describe, expect, test } from 'vitest'
import { RIGS } from '../data/gear.js'
import { TARGETS } from '../data/targets.js'
import { clearWindows, nightOf, trackTarget } from './sky.js'
import { MARGIN_DEG } from './tonight.js'
import reference from './fixtures/reference-windows.json'

const TOLERANCE_MINUTES = 5
const { site, mask, rules } = reference.inputs
const minutesFrom = (/** @type {Date} */ time, /** @type {string} */ expected) =>
  Math.abs(+time - Date.parse(expected)) / 60_000

test('covers ten targets on a winter and a summer date, with the edge cases', () => {
  expect(reference.nights.map((n) => n.date.slice(5, 7))).toEqual(['01', '07'])
  for (const night of reference.nights) {
    expect(new Set(night.targets.map((t) => t.id)).size).toBe(10)
    expect(night.targets.some((t) => t.windows.length === 0)).toBe(true)
  }
  expect(reference.nights.flatMap((n) => n.targets).some((t) => t.windows.length === 2)).toBe(true)
})

test("was worked out with the app's margin and altitude floor", () => {
  expect(rules.marginDeg).toBe(MARGIN_DEG)
  for (const rig of RIGS) expect(rig.minAltDeg).toBe(rules.minAltDeg)
})

describe.each(reference.nights)('the night of $date', ({ date, dusk, dawn, targets }) => {
  const night = () => {
    const found = nightOf(date, site)
    if (!found) throw new Error(`no darkness on ${date}`)
    return found
  }

  test('dusk and dawn agree', () => {
    expect(minutesFrom(night().start, dusk)).toBeLessThanOrEqual(TOLERANCE_MINUTES)
    expect(minutesFrom(night().end, dawn)).toBeLessThanOrEqual(TOLERANCE_MINUTES)
  })

  test.each(targets)('$id has the same windows', ({ id, ra, dec, windows }) => {
    const target = TARGETS.find((t) => t.id === id)
    // A moved position would make the saved answer stale: run the script again.
    expect([target?.ra, target?.dec]).toEqual([ra, dec])

    const { start, end } = night()
    const found = clearWindows(trackTarget({ ra, dec }, site, start, end), mask, rules)

    expect(found).toHaveLength(windows.length)
    found.forEach((window, i) => {
      expect(minutesFrom(window.start, windows[i]?.start ?? '')).toBeLessThanOrEqual(TOLERANCE_MINUTES)
      expect(minutesFrom(window.end, windows[i]?.end ?? '')).toBeLessThanOrEqual(TOLERANCE_MINUTES)
    })
  })
})
