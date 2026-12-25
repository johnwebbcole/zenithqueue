import { describe, expect, it } from 'vitest'
import { missingDetail, placeAfter, problems, readDecisions, runOrder, stateOf } from './roadmap.mjs'

/** @typedef {import('./roadmap.mjs').Issue} Issue */
/** @typedef {import('./roadmap.mjs').Item} Item */

const decisions = readDecisions(`
| ID | Decision | Section |
| --- | --- | --- |
| D-1 | Dark is 18° | Targets |
| D-2 | Replaced by D-3. | Targets |
| D-3 | Free | Release |
| Q-1 | Answered by D-3. | |
`)
const BODY = ['Goal', 'Design', 'Interaction model', 'Builds on', 'Proposed approach', 'Out of scope', 'Testing', 'Effort']
  .map((name) => `## ${name}\n\nFollows D-1.\n`)
  .join('\n')

/**
 * @param {number} number
 * @param {Partial<Issue> & { phase?: number, priority?: string }} [over]
 * @returns {Issue}
 */
function issue(number, { phase = 1, priority = 'high', ...over } = {}) {
  return {
    number,
    title: `Issue ${number}`,
    body: BODY,
    labels: ['kind: feature', 'category: core', `priority: ${priority}`, 'model: sonnet'],
    milestone: { number: phase, title: `Phase ${phase}` },
    openBlockers: [],
    openPrs: [],
    ...over,
  }
}

/**
 * @param {number} number
 * @param {Partial<Item>} [over]
 * @returns {Item}
 */
const item = (number, over) => ({
  id: `item-${number}`,
  number,
  closed: false,
  status: 'Todo',
  milestone: 1,
  ...over,
})

describe('runOrder', () => {
  it('sorts by milestone, then priority, then number', () => {
    const issues = [
      issue(1, { phase: 2 }),
      issue(9, { priority: 'low' }),
      issue(8),
      issue(7),
      issue(6, { priority: 'medium' }),
    ]
    expect(runOrder(issues, [], decisions).map((t) => t.number)).toEqual([7, 8, 6, 9, 1])
  })

  it('puts issues with no milestone or priority last', () => {
    const issues = [issue(1, { milestone: null }), issue(2, { labels: [] }), issue(3, { milestone: null }), issue(4)]
    expect(runOrder(issues, [], decisions).map((t) => t.number)).toEqual([4, 2, 1, 3])
  })
})

describe('stateOf', () => {
  it('is ready only with nothing in the way', () => {
    expect(stateOf(issue(1), 'Todo', decisions)).toBe('ready')
    expect(stateOf(issue(1), 'In Progress', decisions)).toBe('in progress')
    expect(stateOf(issue(1, { openBlockers: [2] }), 'Todo', decisions)).toBe('blocked')
    expect(stateOf(issue(1, { openPrs: [3] }), 'In Progress', decisions)).toBe('in review')
    expect(stateOf(issue(1, { labels: ['owner'] }), 'Todo', decisions)).toBe('owner')
    expect(stateOf(issue(1, { labels: ['owner', 'deferred'] }), 'Todo', decisions)).toBe('deferred')
  })
})

describe('missingDetail', () => {
  it('accepts a full issue, and leaves owner work alone', () => {
    expect(missingDetail(issue(1), decisions)).toEqual([])
    expect(missingDetail(issue(1, { body: 'Try it', labels: ['owner'] }), decisions)).toEqual([])
  })

  it('reports sections that are absent, or hold only the template comment', () => {
    const body = BODY.replace('## Testing\n\nFollows D-1.', '## Testing\n\n<!-- Specs -->').replace('## Goal', '## Aim')
    expect(missingDetail(issue(1, { body }), decisions)).toEqual(['has no "Goal" section', 'has no "Testing" section'])
  })

  it('asks a finding for its own sections', () => {
    const body = '## Problem\r\n\r\nWrong\r\n\r\n## Design\r\n\r\nNone\r\n'
    expect(missingDetail(issue(1, { body, labels: ['kind: finding'] }), decisions)).toEqual([
      'has no "Affected files" section',
      'has no "Proposed fix" section',
      'has no "Testing" section',
      'has no "Effort" section',
      'cites no decision in its "Design" section',
    ])
  })

  it('reports citations that are unknown or out of date, even on owner work', () => {
    const body = 'See D-2, D-9 and Q-1. The D2 filter is not a citation.'
    expect(missingDetail(issue(1, { body, labels: ['owner'] }), decisions)).toEqual([
      'cites D-2, which has been replaced or answered',
      'cites D-9, which is not in the design',
      'cites Q-1, which has been replaced or answered',
    ])
  })

  it('keeps a thin issue from being ready', () => {
    expect(stateOf(issue(1, { body: 'Do it' }), 'Todo', decisions)).toBe('needs detail')
  })
})

describe('problems', () => {
  it('finds nothing wrong with a tidy list', () => {
    const issues = [issue(2, { openBlockers: [1] }), issue(1)]
    expect(problems(issues, [item(1), item(2), item(3, { closed: true, status: 'Done' })], decisions)).toEqual([])
  })

  it('does not ask for a model label on owner work', () => {
    const labels = ['kind: feature', 'category: io', 'priority: high', 'owner']
    expect(problems([issue(1, { labels })], [item(1)], decisions)).toEqual([])
  })

  it('reports each disagreement', () => {
    const issues = [issue(1, { openBlockers: [2] }), issue(2, { labels: ['kind: feature'] }), issue(3, { milestone: null })]
    const items = [item(1), item(2, { status: 'Done' }), item(4, { closed: true })]
    expect(problems(issues, items, decisions)).toEqual([
      '#1 is listed above #2, which blocks it',
      '#2 has 0 "category:" labels, not one',
      '#2 has 0 "priority:" labels, not one',
      '#2 has 0 "model:" labels, not one',
      '#3 is not in the roadmap project',
      '#3 has no milestone',
      '#2 is Done but still open',
      '#4 is closed but not Done',
    ])
  })
})

describe('placeAfter', () => {
  const items = [item(1), item(2), item(3, { milestone: 3 })]

  it('puts a new issue last in its phase, even when the phase is empty', () => {
    expect(placeAfter(items, 9, 1)?.number).toBe(2)
    expect(placeAfter(items, 9, 2)?.number).toBe(2)
    expect(placeAfter(items, 9, 3)?.number).toBe(3)
  })

  it('puts an issue with no phase at the end, and never after itself', () => {
    expect(placeAfter(items, 9, null)?.number).toBe(3)
    expect(placeAfter(items, 2, 1)?.number).toBe(1)
  })
})
