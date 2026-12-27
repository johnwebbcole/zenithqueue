import { describe, expect, it } from 'vitest'
import {
  checkDecisions,
  finishedWork,
  missingDetail,
  nextReady,
  placeAfter,
  problems,
  readDecisions,
  rewordedDecisions,
  runOrder,
  stateOf,
  toIssue,
} from './roadmap.mjs'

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
    author: 'johnwebbcole',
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

describe('issues by other people', () => {
  const theirs = issue(1, { author: 'someone-else' })
  const orphan = issue(2, { author: null })

  it('are untriaged, however complete, and so is one whose author is gone', () => {
    expect(stateOf(theirs, 'Todo', decisions)).toBe('untriaged')
    expect(stateOf(orphan, 'Todo', decisions)).toBe('untriaged')
    expect(stateOf({ ...theirs, author: 'johnwebbcole' }, 'Todo', decisions)).toBe('ready')
  })

  it('stay untriaged whatever else is true of them', () => {
    expect(stateOf({ ...theirs, labels: ['owner'] }, 'Todo', decisions)).toBe('untriaged')
    expect(stateOf({ ...theirs, labels: ['deferred'] }, 'Todo', decisions)).toBe('untriaged')
    expect(stateOf({ ...theirs, openPrs: [3] }, 'In Progress', decisions)).toBe('untriaged')
    expect(stateOf({ ...theirs, body: 'Do it' }, 'Todo', decisions)).toBe('untriaged')
  })

  it('are never next', () => {
    const tasks = runOrder([theirs, orphan, issue(3), issue(4)], [], decisions)
    expect(nextReady(tasks)?.number).toBe(3)
    expect(nextReady(tasks, [3])?.number).toBe(4)
    expect(nextReady(tasks, [3, 4])).toBeUndefined()
  })

  it('are not reported for repair', () => {
    const thin = { ...theirs, body: 'See D-2', labels: [], milestone: null }
    expect(problems([thin], [], decisions)).toEqual([])
  })
})

describe('toIssue', () => {
  const pr = { number: 5, state: 'OPEN', isCrossRepository: false, author: { login: 'johnwebbcole' } }
  const node = {
    number: 1,
    title: 'Issue 1',
    body: BODY,
    author: { login: 'johnwebbcole' },
    milestone: null,
    labels: { nodes: [{ name: 'kind: feature' }] },
    blockedBy: { nodes: [{ number: 2, state: 'OPEN' }, { number: 3, state: 'CLOSED' }] },
    closedByPullRequestsReferences: { nodes: [pr] },
  }

  it('reads the author, or null when the account was deleted', () => {
    expect(toIssue(node)).toMatchObject({
      author: 'johnwebbcole',
      labels: ['kind: feature'],
      openBlockers: [2],
      openPrs: [5],
    })
    expect(toIssue({ ...node, author: null }).author).toBeNull()
  })

  it("counts only the owner's open pull requests from this repository", () => {
    const nodes = [
      { ...pr, number: 6, author: { login: 'someone-else' } },
      { ...pr, number: 7, author: null },
      { ...pr, number: 8, isCrossRepository: true },
      { ...pr, number: 9, state: 'MERGED' },
      pr,
    ]
    expect(toIssue({ ...node, closedByPullRequestsReferences: { nodes } }).openPrs).toEqual([5])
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

const BEFORE = `
| D-1 | At least 90 minutes. | Targets |
| D-2 | Replaced by D-1. | Targets |
| D-3 | Free. | Release |
| Q-1 | Which store? | Keep localStorage. |
`
/**
 * The design after replacing one piece of text.
 * @param {string} from
 * @param {string} to
 */
const changed = (from, to) => {
  if (!BEFORE.includes(from)) throw new Error(`no "${from}"`)
  return BEFORE.replace(from, to)
}
const REPLACED = changed('At least 90 minutes. | Targets |', 'Replaced by D-4. | Targets |\n| D-4 | At least 60 minutes. | Targets |')

describe('rewordedDecisions', () => {
  it.each([
    ['nothing changed', BEFORE],
    ['a row was added', `${BEFORE}| D-4 | Works offline. | Architecture |\n`],
    ['a decision was properly replaced', REPLACED],
    ['a question was answered', changed('Which store? | Keep localStorage.', 'Answered by D-3. |')],
    ['only the section or the spacing changed', changed('90 minutes. | Targets', '90  minutes.  | How targets are chosen')],
  ])('accepts it when %s', (_, after) => {
    expect(rewordedDecisions(BEFORE, after)).toEqual([])
  })

  it.each([
    ['reworded', changed('90', '60'), 'D-1 was reworded. Restore it, and add a new ID for the change'],
    ['removed', changed('| D-3 | Free. | Release |\n', ''), 'D-3 was removed. Mark it replaced instead'],
    ['used twice', `${BEFORE}| D-3 | Paid. | Release |\n`, 'D-3 is used by more than one row'],
    ['replaced by a missing one', changed('At least 90 minutes.', 'Replaced by D-9.'), 'D-1 is replaced by D-9, which is not in force'],
    ['replaced by an old one', changed('At least 90 minutes.', 'Replaced by D-2.'), 'D-1 is replaced by D-2, which is not in force'],
    ['replaced by itself', changed('At least 90 minutes.', 'Replaced by D-1.'), 'D-1 is replaced by D-1, which is not in force'],
    ['brought back', changed('Replaced by D-1.', 'At least 45 minutes.'), 'D-2 was reworded. Restore it, and add a new ID for the change'],
    ['given a new "until answered"', changed('Keep localStorage.', 'Use IndexedDB.'), 'Q-1 was reworded. Restore it, and add a new ID for the change'],
  ])('reports a row that was %s', (_, after, message) => {
    expect(rewordedDecisions(BEFORE, after)).toEqual([message])
  })
})

describe('finishedWork', () => {
  it('lists closed issues built on a decision no longer in force', () => {
    const closed = [
      { number: 1, author: 'johnwebbcole', body: 'Follows D-1 and D-3.' },
      { number: 2, author: 'johnwebbcole', body: 'Follows D-2, and D-2 again.' },
      { number: 3, author: 'johnwebbcole', body: 'Cites nothing.' },
      { number: 4, author: 'someone-else', body: 'Follows D-2.' },
    ]
    expect(finishedWork(closed, decisions)).toEqual(['#2 cites D-2, which has been replaced or answered'])
  })
})

describe('checkDecisions', () => {
  it('fails for what the change caused, and only warns about the rest', () => {
    const issues = [issue(7), issue(8, { body: BODY.replace('D-1', 'D-2') })]
    expect(checkDecisions(BEFORE, REPLACED, issues, [{ number: 6, author: 'johnwebbcole', body: 'Follows D-1.' }])).toEqual({
      failures: [
        '#7 cites D-1, which has been replaced or answered',
        '#8 cites D-1, which has been replaced or answered',
      ],
      warnings: [
        '#8 cites D-2, which has been replaced or answered',
        '#6 is finished, but cites D-1, which has been replaced or answered. Check the code',
      ],
    })
  })

  it("ignores other people's issues, which nobody may repair", () => {
    const issues = [issue(7, { author: 'someone-else' })]
    const closed = [{ number: 6, author: null, body: 'Follows D-1.' }]
    expect(checkDecisions(BEFORE, REPLACED, issues, closed)).toEqual({ failures: [], warnings: [] })
  })

  it('passes a change that leaves the decisions alone', () => {
    expect(checkDecisions(BEFORE, BEFORE, [issue(7)], [])).toEqual({ failures: [], warnings: [] })
  })
})
