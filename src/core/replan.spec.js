import { describe, expect, test } from 'vitest'
import { planNight } from './planner.js'
import { planAfter, whatChanged } from './replan.js'

const MINUTE = 60_000
const dusk = new Date('2027-01-09T00:00:00Z')
const at = (/** @type {number} */ minutes) => new Date(+dusk + minutes * MINUTE)
const night = { start: dusk, end: at(600) }

const block = (/** @type {string} */ targetId, /** @type {number} */ from, /** @type {number} */ to) => ({
  targetId,
  filter: 'f',
  start: at(from),
  end: at(to),
  endsBecause: /** @type {const} */ ('trees'),
})
const candidate = (/** @type {string} */ id, /** @type {number} */ total, /** @type {number} */ from, /** @type {number} */ to) => ({
  target: { id },
  filter: { id: 'f' },
  score: { total },
  windows: [{ start: at(from), end: at(to), minutes: to - from, endsBecause: /** @type {const} */ ('trees') }],
})

describe('the plan after what was changed', () => {
  const candidates = [candidate('a', 60, 0, 300), candidate('b', 80, 200, 600)]
  const plan = { night, candidates, blocks: planNight(candidates, night) }

  test('is the plan itself when nothing was replanned', () => {
    expect(planAfter([], plan)).toEqual({ blocks: plan.blocks, earlier: null, from: null, notKept: null })
    expect(planAfter([{ targetId: 'a', since: at(50) }], plan).blocks).toBe(plan.blocks)
  })

  test('starts from the last replan, and says what it replaced', () => {
    const first = { replanned: at(100), current: { targetId: 'a', since: at(0) } }
    const once = planAfter([first], plan)
    expect(once.from).toEqual(at(100))
    expect(once.earlier).toEqual(plan.blocks)
    expect(once.blocks).toEqual(planNight(candidates, night, { start: at(100), current: first.current }))
    const twice = planAfter([first, { replanned: at(250), current: null }], plan)
    expect(twice.earlier).toEqual(once.blocks)
    expect(twice.blocks).toEqual([block('b', 250, 600)])
  })

  test('keeps its start when the trees are raised afterwards', () => {
    const raised = [candidate('a', 60, 0, 300), candidate('b', 80, 200, 500)]
    const changes = [{ replanned: at(250), current: null }]
    expect(planAfter(changes, { night, candidates: raised, blocks: planNight(raised, night) }).blocks).toEqual([
      block('b', 250, 500),
    ])
  })
})

describe('a target chosen by hand', () => {
  const candidates = [candidate('a', 20, 0, 600), candidate('b', 90, 0, 600)]
  const plan = { night, candidates, blocks: planNight(candidates, night) }
  const byHand = { targetId: 'a', since: at(100), byHand: true }

  test('is what the new plan starts from, and again at a second replan', () => {
    const first = { replanned: at(110), current: byHand }
    const once = planAfter([first], plan)
    expect(once).toMatchObject({ notKept: null, blocks: [{ targetId: 'a', start: at(100), end: at(190) }, { targetId: 'b' }] })
    const twice = planAfter([first, { replanned: at(150), current: byHand }], plan)
    expect(twice).toMatchObject({ notKept: null, blocks: once.blocks })
  })

  test('is named when it can’t be kept, even if the plan comes back to it later', () => {
    const changes = [{ replanned: at(110), current: byHand }]
    const short = [candidate('a', 20, 0, 150), candidate('b', 90, 0, 400)]
    expect(planAfter(changes, { night, candidates: short, blocks: [] })).toMatchObject({
      notKept: 'a',
      blocks: [{ targetId: 'b' }],
    })
    const [a, b] = short
    if (!a || !b) throw new Error('expected both')
    const returns = [{ ...a, windows: [...a.windows, ...candidate('a', 20, 400, 600).windows] }, b]
    const later = planAfter(changes, { night, candidates: returns, blocks: [] })
    expect(later.blocks.map(({ targetId }) => targetId)).toEqual(['b', 'a'])
    expect(later.notKept).toBe('a')
  })

  test('is named when only minutes of its window are left, after a full turn', () => {
    const changes = [{ replanned: at(148), current: { ...byHand, since: at(20) } }]
    const ending = [candidate('a', 20, 0, 150), candidate('b', 90, 0, 600)]
    expect(planAfter(changes, { night, candidates: ending, blocks: [] })).toMatchObject({
      notKept: 'a',
      blocks: [{ targetId: 'b', start: at(148) }],
    })
  })

  test('is not named when it stays because nothing else fits, or when the planner chose it', () => {
    const late = [candidate('a', 20, 0, 600), candidate('b', 90, 0, 600)]
    const changes = [{ replanned: at(530), current: { ...byHand, since: at(520) } }]
    expect(planAfter(changes, { night, candidates: late, blocks: [] })).toMatchObject({
      notKept: null,
      blocks: [{ targetId: 'a' }],
    })
    const own = [{ replanned: at(110), current: { targetId: 'a', since: at(100) } }]
    expect(planAfter(own, plan)).toMatchObject({ notKept: null, blocks: [{ targetId: 'b' }] })
  })
})

describe('a target too small for the scope (D-47)', () => {
  const candidates = [{ ...candidate('tiny', 90, 0, 600), tooSmall: true }, candidate('a', 20, 0, 300)]
  const plan = { night, candidates, blocks: planNight(candidates, night) }
  const replanWith = (/** @type {import('./planner.js').Underway | null} */ current) =>
    planAfter([{ replanned: at(100), current }], plan)

  test('stays out of a replan, unless it was chosen by hand', () => {
    expect(replanWith(null).blocks).toEqual([block('a', 100, 300)])
    expect(replanWith({ targetId: 'tiny', since: at(100), byHand: true })).toMatchObject({
      notKept: null,
      blocks: [{ targetId: 'tiny', start: at(100) }],
    })
  })
})

describe('what a replan changed', () => {
  test('nothing, when the rest of the night is as before', () => {
    const before = [block('a', 0, 90), block('b', 90, 300), block('c', 300, 600)]
    const changed = whatChanged(before, before.slice(1), at(100))
    expect(changed.turns.map(({ change }) => change)).toEqual(['same', 'same'])
    expect(changed.dropped).toEqual([])
    // It counts from the replan, however it began.
    expect(whatChanged(before, [block('b', 100, 300), block('c', 300, 600)], at(100)).turns[0]?.change).toBe('same')
  })

  test('new turns, moved ones with their old times, and dropped ones', () => {
    const before = [block('a', 0, 200), block('b', 200, 400), block('c', 400, 600)]
    const after = [block('a', 0, 250), block('d', 250, 400), block('c', 400, 600)]
    expect(whatChanged(before, after, at(100))).toEqual({
      turns: [
        { block: after[0], change: 'moved', was: before[0] },
        { block: after[1], change: 'new', was: null },
        { block: after[2], change: 'same', was: before[2] },
      ],
      dropped: [before[1]],
    })
  })

  test('a target shot twice is matched in order', () => {
    const before = [block('a', 0, 200), block('b', 200, 400), block('a', 400, 600)]
    expect(whatChanged(before, [block('a', 0, 200), block('a', 420, 600)], at(100)).turns.map(({ change }) => change)).toEqual([
      'same',
      'moved',
    ])
    expect(whatChanged(before, [block('a', 400, 600)], at(100))).toMatchObject({
      turns: [{ change: 'same' }],
      dropped: [before[0], before[1]],
    })
    // The first turn was over already.
    expect(whatChanged(before, [block('a', 400, 600)], at(300)).turns[0]?.change).toBe('same')
  })
})
