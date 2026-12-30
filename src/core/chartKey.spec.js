import { expect, test } from 'vitest'
import { targetMarks, timelineMarks } from './chartKey.js'

const ids = (/** @type {import('./chartKey.js').Mark[]} */ marks) => marks.map(({ id }) => id)

test('a chart and its bar have every mark, in one order', () => {
  expect(ids(timelineMarks({ chart: { minAltDeg: 30, moonUp: true }, flips: true }))).toEqual([
    'target', 'thick', 'trees', 'moon', 'floor', 'clear', 'planned', 'flip',
  ])
})

test('a bar alone has only its own marks', () => {
  expect(ids(timelineMarks({ flips: true }))).toEqual(['clear', 'planned', 'flip'])
  expect(ids(timelineMarks({ flips: false }))).toEqual(['clear', 'planned'])
})

test('a target’s page names its five marks, with the words Tonight uses for the same ones', () => {
  const marks = targetMarks({ name: 'Crab Nebula', minAltDeg: 40, marginDeg: 2 })
  expect(marks.map(({ label }) => label)).toEqual([
    'Crab Nebula', 'Clear to shoot', 'Trees in its direction', '2° margin above the trees', 'Lowest altitude, 40°',
  ])
  const tonight = timelineMarks({ chart: { minAltDeg: 40, moonUp: false }, flips: false }).map(({ label }) => label)
  expect(tonight).toEqual(expect.arrayContaining(['Clear to shoot', 'Trees in its direction', 'Lowest altitude, 40°']))
})
