import { describe, expect, test } from 'vitest'
import { RIGS } from '../data/gear.js'
import { suggestRig, suggestionLine } from './suggest.js'

/** @typedef {import('./gear.js').Rig} Rig */
/** @typedef {import('./suggest.js').PlanSummary} PlanSummary */

const [long, short] = /** @type {[Rig, Rig]} */ (/** @type {unknown} */ (RIGS))

/** @returns {PlanSummary} */
const plan = (
  /** @type {Rig} */ rig,
  /** @type {number} */ value,
  /** @type {Partial<PlanSummary>} */ changes = {},
) => ({ rig, value, moonlessValue: value, targets: value ? 3 : 0, ...changes })

const winner = (/** @type {PlanSummary[]} */ plans, /** @type {import('./suggest.js').Seeing} */ seeing) =>
  suggestRig(plans, seeing)?.rigId

describe('seeing counts against image scales under 1 arcsecond per pixel (Q-7)', () => {
  const close = [plan(long, 1000), plan(short, 800)]
  const lopsided = [plan(long, 2000), plan(short, 800)]

  test('poor seeing turns a close night to the coarser scope', () => {
    expect(winner(close, 'steady')).toBe('f10')
    expect(winner(close, 'average')).toBe('f10')
    expect(winner(close, 'poor')).toBe('f4')
  })

  test('poor seeing does not turn a lopsided night', () => {
    expect(winner(lopsided, 'poor')).toBe('f10')
  })

  test('average seeing multiplies by 0.9', () => {
    expect(winner([plan(long, 1000), plan(short, 901)], 'average')).toBe('f4')
    expect(winner([plan(long, 1000), plan(short, 899)], 'average')).toBe('f10')
  })

  test('goes by image scale, not by id', () => {
    const renamed = [plan({ ...long, id: 'a' }, 1000), plan({ ...short, id: 'f10' }, 800)]
    expect(winner(renamed, 'poor')).toBe('f10')
    // Two coarse scopes: seeing counts against neither.
    const coarse = [plan({ ...short, id: 'one' }, 1000), plan({ ...short, id: 'two' }, 800)]
    expect(winner(coarse, 'poor')).toBe('one')
  })

  test('says so when seeing decides it', () => {
    expect(suggestRig(close, 'poor')?.reason).toEqual({ kind: 'seeing', otherRigId: 'f10' })
    expect(suggestRig(lopsided, 'poor')?.reason).toEqual({ kind: 'better', otherRigId: 'f4' })
  })
})

describe('empty plans', () => {
  test('an empty plan never wins', () => {
    for (const plans of [
      [plan(long, 0), plan(short, 1)],
      [plan(short, 1), plan(long, 0)],
    ]) {
      expect(suggestRig(plans, 'poor')).toEqual({ rigId: 'f4', reason: { kind: 'only', otherRigId: 'f10', moon: false } })
    }
  })

  test('says when the moon is why the other scope has nothing', () => {
    const plans = [plan(long, 0, { moonlessValue: 10 }), plan(short, 900)]
    expect(suggestRig(plans, 'average')?.reason).toEqual({ kind: 'only', otherRigId: 'f10', moon: true })
  })

  test('suggests nothing when every plan is empty, or there is none', () => {
    expect(suggestRig([plan(long, 0), plan(short, 0)], 'steady')).toBeNull()
    expect(suggestRig([], 'steady')).toBeNull()
  })

  test('one rig alone works', () => {
    expect(suggestRig([plan(long, 5)], 'poor')).toEqual({ rigId: 'f10', reason: { kind: 'alone' } })
  })
})

describe('the moon', () => {
  test('is the reason when the other scope would win without it', () => {
    const plans = [plan(long, 500, { moonlessValue: 2000 }), plan(short, 900)]
    expect(suggestRig(plans, 'steady')).toEqual({ rigId: 'f4', reason: { kind: 'moon', otherRigId: 'f10' } })
  })

  test('is not counted twice: only the plans decide the winner', () => {
    const plans = [plan(long, 1000), plan(short, 900, { moonlessValue: 5000 })]
    expect(winner(plans, 'steady')).toBe('f10')
  })
})

test('ties are settled for the coarser scope, whatever the order', () => {
  const tied = [plan(long, 1000), plan(short, 900)]
  expect(winner(tied, 'average')).toBe('f4')
  expect(winner(tied.toReversed(), 'average')).toBe('f4')
  expect(suggestRig([plan(long, 7), plan(short, 7)], 'steady')).toEqual({
    rigId: 'f4',
    reason: { kind: 'tie', otherRigId: 'f10' },
  })
  const twins = [plan({ ...short, id: 'b' }, 7), plan({ ...short, id: 'a' }, 7)]
  expect(winner(twins, 'steady')).toBe('a')
})

describe('the sentence', () => {
  const line = (/** @type {PlanSummary[]} */ plans, /** @type {import('./suggest.js').Seeing} */ seeing = 'steady') => {
    const suggestion = suggestRig(plans, seeing)
    return suggestion && suggestionLine(suggestion, plans)
  }

  test('names the scopes from their profiles, and counts targets', () => {
    expect(line([plan(long, 1000, { targets: 1 }), plan(short, 500)])).toBe(
      `${long.name} tonight: one target, a stronger night than with ${short.name}.`,
    )
    expect(line([plan(long, 100), plan(short, 500)])).toBe(
      `${short.name} tonight: three targets, a stronger night than with ${long.name}.`,
    )
  })

  test('gives each reason', () => {
    expect(line([plan(long, 1000), plan(short, 800)], 'poor')).toContain(`the seeing counts against ${long.name}`)
    expect(line([plan(long, 5, { moonlessValue: 50 }), plan(short, 9)])).toContain(`the moon costs ${long.name} more`)
    expect(line([plan(long, 0), plan(short, 9)])).toContain(`nothing to plan for ${long.name}`)
    expect(line([plan(long, 0, { moonlessValue: 1 }), plan(short, 9)])).toContain(`the moon leaves ${long.name} nothing`)
    expect(line([plan(long, 7), plan(short, 7)])).toContain(`as strong a night as with ${long.name}`)
    expect(line([plan(long, 7, { targets: 12 })])).toBe(`${long.name} tonight: 12 targets.`)
  })
})

describe('a nearly finished target (D-23)', () => {
  const heart = { name: 'Heart Nebula', hoursLeft: 4 }
  const equal = [plan(long, 1000, { extra: 200, moonlessExtra: 200, nearlyDone: heart }), plan(short, 1000)]
  const line = (/** @type {PlanSummary[]} */ plans, /** @type {import('./suggest.js').Seeing} */ seeing = 'steady') => {
    const suggestion = suggestRig(plans, seeing)
    return suggestion && suggestionLine(suggestion, plans)
  }

  test('wins between otherwise equal nights, and the line gives its remaining hours', () => {
    // Without it the tie would go to the coarser scope.
    expect(suggestRig(equal, 'steady')).toEqual({ rigId: 'f10', reason: { kind: 'finishing', otherRigId: 'f4' } })
    expect(line(equal)).toBe(`${long.name} tonight: three targets, because the Heart Nebula needs 4 more hours.`)
  })

  test('adds its hours to any other reason', () => {
    const ahead = [plan(long, 2000, { extra: 200, nearlyDone: heart }), plan(short, 800)]
    expect(line(ahead)).toBe(
      `${long.name} tonight: three targets, a stronger night than with ${short.name}, ` +
        'and the Heart Nebula needs 4 more hours.',
    )
    expect(line([ahead[0] ?? plan(long, 1)])).toBe(
      `${long.name} tonight: three targets, and the Heart Nebula needs 4 more hours.`,
    )
  })

  test('says nothing about one the suggested scope does not shoot', () => {
    const other = [plan(long, 2000), plan(short, 800, { extra: 100, nearlyDone: heart })]
    expect(line(other)).not.toContain('Heart')
  })

  test('counts toward the night without the moon too', () => {
    const plans = [
      plan(long, 500, { moonlessValue: 800, moonlessExtra: 200 }),
      plan(short, 900, { moonlessValue: 900 }),
    ]
    expect(suggestRig(plans, 'steady')?.reason).toEqual({ kind: 'moon', otherRigId: 'f10' })
  })

  test('words one hour, part hours and names that take no article', () => {
    const needs = (/** @type {string} */ name, /** @type {number} */ hoursLeft) =>
      line([plan(long, 1, { extra: 1, nearlyDone: { name, hoursLeft } })])
    expect(needs('M106', 1)).toContain('and M106 needs 1 more hour.')
    expect(needs('Bode’s Galaxy', 0.5)).toContain('and Bode’s Galaxy needs 0.5 more hours.')
    expect(needs('Leo Triplet', 2)).toContain('and the Leo Triplet needs 2 more hours.')
  })
})

test('names the date for any night but tonight', () => {
  const long = /** @type {import('./gear.js').Rig} */ (RIGS[0])
  const plans = [{ rig: long, value: 7, moonlessValue: 7, targets: 2 }]
  const suggestion = /** @type {import('./suggest.js').Suggestion} */ (suggestRig(plans, 'average'))
  expect(suggestionLine(suggestion, plans)).toBe(`${long.name} tonight: two targets.`)
  expect(suggestionLine(suggestion, plans, '2027-01-08')).toBe(`${long.name} on Jan 8, 2027: two targets.`)
})
