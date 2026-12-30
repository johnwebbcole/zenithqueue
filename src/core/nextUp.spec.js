import { describe, expect, test } from 'vitest'
import { canReplan, duration, lastReplan, loadChanges, nextUp, saveChanges, withPick, withReplan, withoutLast } from './nextUp.js'
import { planNight } from './planner.js'
import { planAfter } from './replan.js'

/** @typedef {Parameters<typeof nextUp>[2][number]} Candidate */
/** @typedef {[from: number, to: number, endsBecause?: import('./sky.js').EndReason]} Span  minutes after dusk */

const MINUTE = 60_000
const dusk = new Date('2027-01-09T00:00:00Z')
const at = (/** @type {number} */ minutes) => new Date(+dusk + minutes * MINUTE)
const night = { start: dusk, end: at(600) }

/** @returns {Candidate} */
const candidate = (/** @type {string} */ id, /** @type {number} */ total, /** @type {Span[]} */ ...spans) => ({
  target: { id },
  filter: { id: `${id}-filter` },
  score: { total },
  windows: spans.map(([from, to, endsBecause = 'trees']) => ({
    start: at(from),
    end: at(to),
    minutes: to - from,
    endsBecause,
  })),
})

const block = (
  /** @type {string} */ targetId,
  /** @type {number} */ from,
  /** @type {number} */ to,
  /** @type {import('./planner.js').Block['endsBecause']} */ endsBecause = 'trees',
) => ({ targetId, filter: `${targetId}-filter`, start: at(from), end: at(to), endsBecause })

const candidates = [
  candidate('a', 80, [0, 240]),
  candidate('b', 70, [120, 600, 'dawn']),
  candidate('c', 60, [0, 400, 'low']),
  candidate('d', 50, [0, 300, 'moon']),
  candidate('e', 40, [0, 500]),
]
// Nothing is planned from 400 to 420, or from 560 to dawn.
const plan = { night, blocks: [block('a', 30, 240), block('c', 240, 400, 'low'), block('b', 420, 560, 'better target')] }

const ids = (/** @type {{ targetId: string }[]} */ turns) => turns.map((turn) => turn.targetId)
const see = (/** @type {number} */ minutes, /** @type {import('./nextUp.js').Change[]} */ picks = []) =>
  nextUp(at(minutes), plan, candidates, picks)
const picked = (/** @type {string} */ targetId, /** @type {number} */ since) => ({ targetId, since: at(since) })

describe('the current target', () => {
  test('during a block: the time left, what ends it and the next one', () => {
    const view = see(100.5)
    expect(view.phase).toBe('night')
    expect(view.current).toEqual({
      targetId: 'a',
      filter: 'a-filter',
      end: at(240),
      minutesLeft: 139,
      endsBecause: 'trees',
      manual: false,
      since: at(30),
    })
    expect(view.next).toEqual(plan.blocks[1])
  })

  test('a block ends the moment the next begins', () => {
    expect(see(240).current?.targetId).toBe('c')
    expect(see(240).next?.targetId).toBe('b')
  })

  test('in a gap there is none, only what comes next', () => {
    const view = see(410)
    expect(view.current).toBeNull()
    expect(view.next?.targetId).toBe('b')
    expect(view.phase).toBe('night')
  })

  test('before dusk: when the first target starts, and no replacements', () => {
    expect(see(-60)).toEqual({ phase: 'before', current: null, next: plan.blocks[0], replacements: [], picked: false })
  })

  test('after dark but before the first target', () => {
    expect(see(10).phase).toBe('night')
    expect(see(10).next?.targetId).toBe('a')
  })

  test('after dawn there is nothing', () => {
    expect(see(600)).toEqual({ phase: 'after', current: null, next: null, replacements: [], picked: false })
  })

  test('after the last target there is nothing left', () => {
    expect(see(570)).toEqual({ phase: 'night', current: null, next: null, replacements: [], picked: false })
  })
})

describe('a meridian flip (D-21)', () => {
  const flipping = {
    night,
    blocks: [{ ...block('a', 30, 240), flipAt: at(130) }, block('c', 240, 400, 'low')],
  }
  const crossers = candidates.map((c) => ({ ...c, crossing: at(130) }))
  const flipAt = (/** @type {number} */ minutes, /** @type {import('./nextUp.js').ManualPick[]} */ picks = []) =>
    nextUp(at(minutes), flipping, crossers, picks).current?.flipAt

  test('is given while it is still to come, and not once it has passed', () => {
    expect(flipAt(100)).toEqual(at(130))
    expect(flipAt(130)).toBeUndefined()
    expect(flipAt(200)).toBeUndefined()
  })

  test('is given for a target chosen by hand, if it comes before its window ends', () => {
    expect(flipAt(100, [picked('e', 100)])).toEqual(at(130))
    const late = [{ ...candidate('late', 50, [0, 120]), crossing: at(130) }]
    const view = nextUp(at(20), { night, blocks: [] }, late, [picked('late', 10)])
    expect(view.current?.targetId).toBe('late')
    expect(view.current?.flipAt).toBeUndefined()
  })
})

describe('replacements', () => {
  test('the best three clear now, without the current target', () => {
    // Score times the minutes left after setup: b 70 × 430, c 60 × 230, e 40 × 330, d 50 × 130.
    expect(ids(see(160).replacements)).toEqual(['b', 'c', 'e'])
  })

  test('each says when its window ends, why, and which filter', () => {
    expect(see(160).replacements[1]).toEqual({
      targetId: 'c',
      filter: 'c-filter',
      end: at(400),
      minutesLeft: 240,
      endsBecause: 'low',
    })
  })

  test('a lower score with far longer left ranks higher', () => {
    const two = [candidate('brief', 60, [0, 100]), candidate('long', 30, [0, 500])]
    expect(ids(nextUp(at(0), { night, blocks: [] }, two).replacements)).toEqual(['long', 'brief'])
  })

  test.each([
    [85, []],
    [89.5, []],
    [90, ['x']],
  ])('with %s minutes left: %j (D-14, Q-6)', (left, expected) => {
    const one = [candidate('x', 90, [0, 300])]
    expect(ids(nextUp(at(300 - left), { night, blocks: [] }, one).replacements)).toEqual(expected)
  })

  test('one that is not clear yet, or has set, is left out', () => {
    expect(ids(see(10).replacements)).not.toContain('b')
    expect(ids(see(245).replacements)).not.toContain('a')
  })

  test('fewer than three', () => {
    expect(ids(see(350).replacements)).toEqual(['b', 'e'])
    expect(ids(see(415).replacements)).toEqual(['b'])
    expect(see(520).replacements).toEqual([])
  })
})

describe('a change of target by hand', () => {
  test('it becomes current until its own window ends', () => {
    const view = see(100, [picked('e', 100)])
    expect(view.current).toEqual({
      targetId: 'e',
      filter: 'e-filter',
      end: at(500),
      minutesLeft: 400,
      endsBecause: 'trees',
      manual: true,
      byHand: true,
      since: at(100),
    })
    expect(view.picked).toBe(true)
    expect(view.next?.targetId).toBe('c')
    expect(ids(view.replacements)).toContain('a')
    expect(ids(view.replacements)).not.toContain('e')
  })

  test('the next planned target is never the current one', () => {
    expect(see(100, [picked('c', 100)]).next?.targetId).toBe('b')
  })

  test('the last pick counts', () => {
    expect(see(100, [picked('e', 50), picked('c', 90)]).current?.targetId).toBe('c')
  })

  test('picking the target the plan has now follows the plan', () => {
    const view = see(100, [picked('e', 50), picked('a', 90)])
    expect(view.current).toMatchObject({ targetId: 'a', end: at(240), manual: false })
    expect(view.picked).toBe(true)
  })

  test('once its window has ended, the plan takes over', () => {
    const view = see(350, [picked('d', 100)])
    expect(view.current?.targetId).toBe('c')
    expect(view.picked).toBe(false)
  })

  test('it does not come back with a later window (D-20)', () => {
    const twice = [candidate('two', 50, [0, 100], [200, 400])]
    const picks = [picked('two', 50)]
    expect(nextUp(at(250), { night, blocks: [] }, twice, picks).current).toBeNull()
  })

  test('a target this night does not have is ignored', () => {
    expect(see(100, [picked('gone', 100)]).current?.targetId).toBe('a')
  })

  test('a new pick keeps the ones in force, for undo, and drops expired ones', () => {
    const picks = [picked('e', 100)]
    expect(withPick(picks, see(110, picks), 'c', at(110))).toEqual([...picks, picked('c', 110)])
    expect(withPick(picks, see(550, picks), 'b', at(550))).toEqual([picked('b', 550)])
  })
})

describe('replanning from now (D-22)', () => {
  const replanned = (/** @type {number} */ minutes, /** @type {import('./planner.js').Underway | null} */ current) => ({
    replanned: at(minutes),
    current,
  })

  test('notes the time, and the target being shot with when its turn began', () => {
    expect(withReplan([], see(100), at(100))).toEqual([replanned(100, picked('a', 30))])
    expect(withReplan([], see(410), at(410))).toEqual([replanned(410, null)])
  })

  test('a target chosen by hand is the one being shot, and is part of the new plan from then on', () => {
    const picks = [picked('e', 100)]
    const changes = withReplan(picks, see(150, picks), at(150))
    expect(changes).toEqual([...picks, replanned(150, { ...picked('e', 100), byHand: true })])
    const view = see(160, changes)
    expect(view.picked).toBe(false)
    expect(view.current?.targetId).toBe('a')
  })

  test('a target kept by one replan is still the one chosen by hand at the next, for that turn only', () => {
    const changes = [picked('e', 100), replanned(150, { ...picked('e', 100), byHand: true })]
    const kept = { night, blocks: [block('e', 100, 200), block('a', 200, 300), block('e', 300, 500)] }
    const again = (/** @type {number} */ minutes) =>
      withReplan(changes, nextUp(at(minutes), kept, candidates, changes), at(minutes)).at(-1)
    expect(again(180)).toEqual(replanned(180, { ...picked('e', 100), byHand: true }))
    expect(again(250)).toEqual(replanned(250, picked('a', 200)))
    // The planner chose to come back to it.
    expect(again(350)).toEqual(replanned(350, picked('e', 300)))
  })

  test('the planner’s own target, kept by one replan, is still the planner’s at the next', () => {
    const changes = [replanned(100, picked('a', 30))]
    expect(withReplan(changes, see(150, changes), at(150)).at(-1)).toEqual(replanned(150, picked('a', 30)))
  })

  test('choosing the target the plan has now is choosing it by hand, from that moment', () => {
    const picks = [picked('e', 50), picked('a', 90)]
    expect(withReplan(picks, see(100, picks), at(100)).at(-1)).toEqual(replanned(100, { ...picked('a', 90), byHand: true }))
    // Also when the plan comes round to it after it was chosen.
    const early = [picked('c', 200)]
    expect(withReplan(early, see(250, early), at(250)).at(-1)).toEqual(replanned(250, { ...picked('c', 200), byHand: true }))
  })

  test('a target that took over when the trees were raised has been shot only since then', () => {
    // a has been planned since 30, but e was being shot until the trees were raised at 90.
    expect(withReplan([], see(100), at(100), { targetId: 'e', at: at(90) })).toEqual([replanned(100, picked('a', 90))])
    // The same target before and after, or one whose turn came later, keeps its own start.
    expect(withReplan([], see(100), at(100), { targetId: 'a', at: at(90) })).toEqual([replanned(100, picked('a', 30))])
    expect(withReplan([], see(250), at(250), { targetId: 'a', at: at(90) })).toEqual([replanned(250, picked('c', 240))])
  })

  test('undo takes back one change at a time, and restores what was chosen before the replan', () => {
    const changes = [picked('e', 100), replanned(150, picked('e', 100)), picked('c', 160)]
    const before = withoutLast(changes, see(170, changes))
    expect(before).toEqual(changes.slice(0, 2))
    const first = withoutLast(before, see(170, before))
    expect(first).toEqual(changes.slice(0, 1))
    expect(see(170, first).current).toMatchObject({ targetId: 'e', manual: true })
  })

  test('once a later pick has ended, undo takes back the replan, and a new pick keeps it', () => {
    const changes = [replanned(100, null), picked('d', 110)]
    // d's window ends at 300.
    expect(see(350, changes).picked).toBe(false)
    expect(withoutLast(changes, see(350, changes))).toEqual([])
    expect(withPick(changes, see(350, changes), 'e', at(350))).toEqual([replanned(100, null), picked('e', 350)])
  })

  test('only the last replan counts, and undo goes back to the one before', () => {
    const changes = [replanned(100, null), replanned(200, null)]
    expect(lastReplan(changes)).toEqual({ earlier: changes.slice(0, 1), replan: changes[1], picks: [] })
    expect(withoutLast(changes, see(210, changes))).toEqual(changes.slice(0, 1))
    expect(lastReplan([])).toEqual({ earlier: [], replan: null, picks: [] })
  })
})

describe('whether there is anything to replan', () => {
  // The only target clear is too small for the scope, so it is offered and never planned (D-47).
  const tiny = [{ ...candidate('tiny', 90, [0, 600]), tooSmall: true }]
  const empty = { night, blocks: planNight(tiny, night) }

  test('a night with a plan has, in a gap too', () => {
    expect(canReplan(plan.blocks, see(100))).toBe(true)
    expect(see(410).current).toBeNull()
    expect(canReplan(plan.blocks, see(410))).toBe(true)
  })

  test('a night with an empty plan has nothing, until a target is chosen by hand', () => {
    const before = nextUp(at(100), empty, tiny)
    expect(empty.blocks).toEqual([])
    expect(ids(before.replacements)).toEqual(['tiny'])
    expect(canReplan(empty.blocks, before)).toBe(false)

    const picks = withPick([], before, 'tiny', at(100))
    const after = nextUp(at(100), empty, tiny, picks)
    expect(canReplan(empty.blocks, after)).toBe(true)
    // And the replan stays on it.
    const { blocks } = planAfter(withReplan(picks, after, at(100)), { ...empty, candidates: tiny })
    expect(blocks).toEqual([block('tiny', 100, 600)])
  })
})

describe('saving picks', () => {
  const store = () => {
    /** @type {Map<string, string>} */
    const items = new Map()
    return {
      getItem: (/** @type {string} */ key) => items.get(key) ?? null,
      setItem: (/** @type {string} */ key, /** @type {string} */ value) => void items.set(key, value),
    }
  }
  const tonight = { date: '2027-01-08', rigId: 'f4' }

  test('they come back after a reload', () => {
    const saved = store()
    saveChanges(saved, tonight, [picked('e', 100)])
    expect(loadChanges(saved, tonight)).toEqual([picked('e', 100)])
  })

  test('so do replans, in order', () => {
    const saved = store()
    const changes = [picked('e', 100), { replanned: at(150), current: picked('e', 100) }, { replanned: at(410), current: null }]
    saveChanges(saved, tonight, changes)
    expect(loadChanges(saved, tonight)).toEqual(changes)
  })

  test('a replan keeps whether its target was chosen by hand', () => {
    const saved = store()
    const changes = [{ replanned: at(150), current: { ...picked('e', 100), byHand: true } }]
    saveChanges(saved, tonight, changes)
    expect(loadChanges(saved, tonight)).toEqual(changes)
  })

  test.each(['', ',"byHand":false', ',"byHand":"yes"'])(
    'a replan saved with %j, as before that was noted, loads as the planner’s own target',
    (more) => {
      const saved = store()
      const pick = `"targetId":"e","since":"${at(100).toISOString()}"`
      const replan = `{"replanned":"${at(150).toISOString()}","current":{${pick}${more}}}`
      saved.setItem('zenithqueue.next', `{"date":"2027-01-08","rigId":"f4","picks":[{${pick}},${replan}]}`)
      expect(loadChanges(saved, tonight)).toStrictEqual([picked('e', 100), { replanned: at(150), current: picked('e', 100) }])
    },
  )

  test('another night or scope starts afresh', () => {
    const saved = store()
    saveChanges(saved, tonight, [picked('e', 100)])
    expect(loadChanges(saved, { ...tonight, date: '2027-01-09' })).toEqual([])
    expect(loadChanges(saved, { ...tonight, rigId: 'f10' })).toEqual([])
  })

  test.each(['', 'not json', 'null', '{"date":"2027-01-08","rigId":"f4","picks":[{"targetId":1},{"since":"x"},{"replanned":"x"},null]}'])(
    'damaged data %j reads as none',
    (text) => {
      const saved = store()
      saved.setItem('zenithqueue.next', text)
      expect(loadChanges(saved, tonight)).toEqual([])
    },
  )

  test('a store that refuses to save is not an error', () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error('full')
      },
    }
    expect(() => saveChanges(full, tonight, [picked('e', 100)])).not.toThrow()
  })
})

test.each([
  [0, 'under 1 min'],
  [1, '1 min'],
  [59, '59 min'],
  [60, '1 h 0 min'],
  [139, '2 h 19 min'],
])('%s minutes reads as %s', (minutes, words) => {
  expect(duration(minutes)).toBe(words)
})
