import { render } from 'svelte/server'
import { describe, expect, test } from 'vitest'
import NextUpView from './NextUpView.svelte'

const at = (/** @type {string} */ time) => new Date(`2027-01-09T${time}:00-06:00`)
const targets = [
  { id: 'a', names: ['Heart Nebula'] },
  { id: 'b', names: ['Leo Triplet'] },
  { id: 'c', names: ['Rosette Nebula'] },
]
const filters = [{ id: 'f', name: 'Dual filter' }]
const turn = (/** @type {string} */ targetId, /** @type {string} */ end, endsBecause = 'trees') => ({
  targetId,
  filter: 'f',
  end: at(end),
  minutesLeft: 139,
  since: at('00:00'),
  endsBecause: /** @type {import('../core/planner.js').Block['endsBecause']} */ (endsBecause),
})
const block = { targetId: 'b', filter: 'f', start: at('03:00'), end: at('05:00'), endsBecause: /** @type {const} */ ('dawn') }
const empty = { phase: /** @type {const} */ ('night'), current: null, next: null, replacements: [], picked: false }

/** The text on screen, with runs of white space closed up. */
const html = (/** @type {Partial<import('../core/nextUp.js').NextUp>} */ view, /** @type {object} */ more = {}) => {
  const props = {
    view: { ...empty, ...view },
    now: at('01:00'),
    targets,
    filters,
    tz: 'America/Chicago',
    minAltDeg: 30,
    onpick: () => {},
    onundo: () => {},
    hit: null,
    resting: false,
    onhit: () => {},
    onunhit: () => {},
    replan: null,
    canReplan: true,
    onreplan: () => {},
    oncopy: () => {},
    ...more,
  }
  return render(NextUpView, { props }).body
}
const text = (/** @type {Partial<import('../core/nextUp.js').NextUp>} */ view, /** @type {object} */ more = {}) =>
  html(view, more).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')

test('shows the current target, its time, what ends it and what follows', () => {
  const body = text({ current: { ...turn('a', '02:30'), manual: false }, next: block })
  expect(body).toContain('Heart Nebula')
  expect(body).toContain('2 h 19 min left')
  expect(body).toContain('Behind the trees at 2:30 AM')
  expect(body).toContain('Dual filter')
  expect(body).toContain('Then Leo Triplet at 3:00 AM')
  expect(body).not.toContain('Undo')
  expect(body).not.toContain('ASIAIR')
})

test('says when a flip is due, and nothing when none is', () => {
  const current = { ...turn('a', '02:30'), manual: false }
  expect(text({ current: { ...current, flipAt: at('01:40') } })).toContain('Flips at 1:40 AM')
  expect(text({ current })).not.toContain('Flips')
})

test.each([
  ['low', 'Below 30° at 2:30 AM'],
  ['moon', 'The moon stops it at 2:30 AM'],
  ['dawn', 'Dawn at 2:30 AM'],
  ['better target', 'Switch targets at 2:30 AM'],
])('a turn ending because %s says so', (because, words) => {
  expect(text({ current: { ...turn('a', '02:30', because), manual: false } })).toContain(words)
})

test('says a change by hand leaves the ASIAIR alone, and offers undo', () => {
  const body = text({ current: { ...turn('c', '02:30'), manual: true }, picked: true })
  expect(body).toContain('The ASIAIR still follows its plan')
  expect(body).toContain('Undo')
})

test('shows each replacement with when it hits the trees and its filter', () => {
  const body = text({ replacements: [turn('b', '04:00'), turn('c', '05:00', 'dawn')] })
  expect(body).toContain('Leo Triplet 2 h 19 min clear Trees at 4:00 AM Dual filter')
  expect(body).toContain('Rosette Nebula 2 h 19 min clear Dawn at 5:00 AM Dual filter')
})

test('says when no replacement has time enough', () => {
  expect(text({ current: { ...turn('a', '02:30'), manual: false } })).toContain('No other target has 90 clear minutes left')
})

test('in a gap, before dark, after dawn and with nothing left', () => {
  expect(text({ next: block })).toContain('Nothing planned until 3:00 AM')
  expect(text({ phase: 'before', next: block })).toContain('First target at 3:00 AM Leo Triplet in 2 h 0 min')
  expect(text({ phase: 'before' })).toContain('Nothing is planned tonight')
  expect(text({ phase: 'after' })).toContain('Dawn has come')
  expect(text({})).toContain('Nothing left tonight')
})

/** The opening tag of the button that says Hit the trees. */
const hitButton = (/** @type {string} */ body) => body.match(/<button([^>]*)>Hit the trees/)?.[1]

test('offers Hit the trees only with a current target', () => {
  const current = { ...turn('a', '02:30'), manual: false }
  expect(hitButton(html({ current }))).not.toContain('disabled')
  expect(hitButton(html({ next: block }))).toContain('disabled')
  expect(hitButton(html({ current }, { resting: true }))).toContain('disabled')
})

test('says how high the trees are now, where, and offers undo', () => {
  const body = text({}, { hit: { az: 224.6, alt: 40.7, raised: true } })
  expect(body).toContain('Trees raised to 41° in the southwest')
  expect(body).toContain('Undo')
})

test('says nothing changed, with nothing to undo, when the trees were already higher', () => {
  const body = text({}, { hit: { az: 224.6, alt: 40.7, raised: false } })
  expect(body).toContain('The trees in the southwest were already that high. Nothing changed.')
  expect(body).not.toContain('Undo')
})

describe('Replan from now', () => {
  const current = { ...turn('a', '02:30'), manual: false }
  const turnOf = (/** @type {string} */ targetId, /** @type {string} */ start, /** @type {string} */ end) => ({
    ...block,
    targetId,
    start: at(start),
    end: at(end),
  })
  /** @type {NonNullable<import('svelte').ComponentProps<typeof NextUpView>['replan']>} */
  const replan = {
    from: at('00:50'),
    turns: [
      { block: turnOf('a', '00:10', '02:30'), change: 'moved', was: turnOf('a', '00:10', '03:00') },
      { block: turnOf('c', '02:30', '05:00'), change: 'new', was: null },
    ],
    dropped: [turnOf('b', '03:00', '05:00')],
    notKept: null,
  }
  const button = (/** @type {string} */ body) => body.match(/<button([^>]*)>Replan from now/)?.[1]

  test('is offered at night when there is a plan, even in a gap', () => {
    expect(button(html({ current }))).not.toContain('disabled')
    expect(button(html({ next: block }))).not.toContain('disabled')
    expect(button(html({}, { canReplan: false }))).toContain('disabled')
    expect(button(html({ current }, { resting: true }))).toContain('disabled')
    expect(button(html({ phase: 'before', next: block }))).toBeUndefined()
    expect(button(html({ phase: 'after' }))).toBeUndefined()
  })

  test('shows the new sequence, what changed, and that the ASIAIR has the old plan', () => {
    const body = text({ current }, { replan })
    expect(body).toContain('Replanned at 12:50 AM')
    expect(body).toContain('Heart Nebula until 2:30 AM Was until 3:00 AM')
    expect(body).toContain('Rosette Nebula 2:30 AM to 5:00 AM New')
    expect(body).toContain('No longer planned: Leo Triplet, 3:00 AM to 5:00 AM')
    expect(body).toContain('The ASIAIR still follows the plan you gave it. Copy this one on Tonight')
    expect(body).toContain('Undo replan')
  })

  test('says when nothing changed, or nothing fits', () => {
    const same = { ...replan, turns: [{ block, change: 'same', was: block }], dropped: [] }
    expect(text({ next: block }, { replan: same })).toContain('The rest of the night stays as it was.')
    const none = text({}, { replan: { ...replan, turns: [], dropped: [] } })
    expect(none).toContain('Nothing fits in the rest of the night.')
    expect(none).not.toContain('Copy this one')
  })

  test('says when the target chosen by hand couldn’t be kept', () => {
    const words = 'Heart Nebula, chosen by hand, isn’t kept: it has too little clear time left.'
    expect(text({}, { replan: { ...replan, notKept: 'a' } })).toContain(words)
    expect(text({}, { replan })).not.toContain('chosen by hand')
    const same = { ...replan, turns: [{ block, change: 'same', was: block }], dropped: [], notKept: 'a' }
    expect(text({}, { replan: same })).not.toContain('stays as it was')
  })

  test('leaves out turns that are over', () => {
    expect(text({}, { replan, now: at('04:00') })).not.toContain('Heart Nebula')
  })

  test('has one Undo at a time: of the target chosen by hand since, then of the replan', () => {
    const body = text({ current: { ...current, manual: true }, picked: true }, { replan })
    expect(body.match(/Undo/g)).toHaveLength(1)
    expect(body).not.toContain('Undo replan')
  })
})

describe('the direction of the current target', () => {
  // City-center coordinates, as published.
  const site = { name: 'Chicago', lat: 41.8781, lon: -87.6298, elevM: 180, tz: 'America/Chicago' }
  const tadpoles = [{ id: 'a', names: ['Tadpoles Nebula'], ra: 80.675, dec: 33.36667 }]
  const current = { ...turn('a', '02:30'), manual: false }
  const seen = (/** @type {string} */ time) => text({ current }, { site, targets: tadpoles, now: new Date(time) })

  test('is given now, and changes as the clock moves on', () => {
    expect(seen('2027-01-08T20:00:00-06:00')).toContain('In the east, 65° up')
    expect(seen('2027-01-09T01:00:00-06:00')).toContain('In the west, 54° up')
  })
})
