import { expect, test } from 'vitest'
import { placeLabels } from './chartLabels.js'

const height = 90
const width = 358

/** A line across the whole night through these altitudes, evenly spaced. */
const line = (/** @type {number[]} */ ...alts) => alts.map((alt, i) => ({ x: i / (alts.length - 1), alt }))

/** The boxes for a chart, with the lowest altitude at 30° and no moon unless given. */
const place = (/** @type {Partial<Parameters<typeof placeLabels>[0]>} */ options = {}) =>
  placeLabels({ width, height, floorDeg: 30, curve: line(70, 70), moon: line(-10, -10), ...options })

/** Whether a line passes through a box, checked at many points along it. */
const covers = (
  /** @type {NonNullable<ReturnType<typeof placeLabels>['floor']>} */ box,
  /** @type {{ x: number, alt: number }[]} */ points,
  across = width,
) =>
  points.slice(1).some((to, i) => {
    const from = /** @type {(typeof points)[number]} */ (points[i])
    return Array.from({ length: 1001 }, (_, step) => step / 1000).some((part) => {
      const x = (from.x + (to.x - from.x) * part) * across
      const y = height - (from.alt + (to.alt - from.alt) * part)
      return x > box.left && x < box.left + box.width && y > box.top && y < box.top + box.height
    })
  })

const inside = (/** @type {ReturnType<typeof placeLabels>['floor']} */ box, across = width) =>
  !!box && box.left >= 0 && box.top >= 0 && box.left + box.width <= across && box.top + box.height <= height

test('the lowest altitude is named at the left of its line, just above it', () => {
  const { floor } = place()
  expect(floor?.left).toBe(0)
  // The line is 60 px down.
  expect((floor?.top ?? 0) + (floor?.height ?? 0)).toBeLessThan(60)
  expect((floor?.top ?? 0) + (floor?.height ?? 0)).toBeGreaterThan(52)
})

test('it moves along the line to stay off the target’s curve', () => {
  const curve = line(35, 40, 80, 80, 80)
  const { floor } = place({ curve })
  expect(inside(floor)).toBe(true)
  expect(floor?.left).toBeGreaterThan(0)
  expect(floor && covers(floor, curve)).toBe(false)
})

test('it goes under the line when the curve runs just above it', () => {
  const { floor } = place({ curve: line(36, 36) })
  expect(floor?.top).toBeGreaterThan(60)
  expect(inside(floor)).toBe(true)
})

test('it is left out when the curve leaves no room anywhere along the line', () => {
  const zigzag = line(...Array.from({ length: 41 }, (_, i) => (i % 2 ? 0 : 80)))
  expect(place({ curve: zigzag }).floor).toBe(null)
})

test('the moon is named beside its curve, clear of the other lines and name', () => {
  const curve = line(10, 80, 10)
  const moon = line(40, 50, 60)
  const boxes = place({ curve, moon })
  const box = boxes.moon
  expect(inside(box)).toBe(true)
  if (!box || !boxes.floor) return
  expect(covers(box, curve)).toBe(false)
  expect(covers(box, moon)).toBe(false)
  expect(covers(box, line(30, 30))).toBe(false)
  // Within a few pixels of the moon's curve.
  const taller = { ...box, top: box.top - 4, height: box.height + 8 }
  expect(covers(taller, moon)).toBe(true)
  const apart =
    box.left >= boxes.floor.left + boxes.floor.width ||
    boxes.floor.left >= box.left + box.width ||
    box.top >= boxes.floor.top + boxes.floor.height ||
    boxes.floor.top >= box.top + box.height
  expect(apart).toBe(true)
})

test('the moon goes unnamed while it is down', () => {
  expect(place().moon).toBe(null)
})

test('a moon near the top is named under its curve', () => {
  const { moon } = place({ curve: line(5, 5), moon: line(88, 88) })
  expect(moon?.top).toBeGreaterThan(2)
  expect(inside(moon)).toBe(true)
})

test('a moon up for too short a stretch to hold its name goes unnamed', () => {
  expect(place({ moon: [{ x: 0, alt: 3 }, { x: 0.04, alt: -1 }, { x: 1, alt: -40 }] }).moon).toBe(null)
})

test('a chart too narrow for the words has neither', () => {
  expect(place({ width: 20, moon: line(50, 50) })).toEqual({ floor: null, moon: null })
})
