import { describe, expect, test } from 'vitest'
import { FILTERS, RIGS } from '../data/gear.js'
import signals from '../data/signals.json' with { type: 'json' }
import { TARGETS } from '../data/targets.js'
import { availableMinutes } from './gallery.js'
import { MAX_NIGHTS, eveningsOf, movedRun, nightsFrom, totalNights } from './nights.js'
import { withSignals } from './pack.js'
import { nightOf } from './sky.js'
import { clearTargets } from './tonight.js'

/** @typedef {import('./tonight.js').ClearTarget} ClearTarget */

// City center, as published, and a made-up tree line.
const chicago = { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' }
const trees = Array.from({ length: 36 }, (_, i) => ({ az: i * 10, alt: 20 + 15 * Math.sin(i) }))
const rig = /** @type {import('./gear.js').Rig} */ (RIGS[1])
const targets = withSignals(TARGETS, signals.targets)

function found(/** @type {string} */ date, site = chicago, /** @type {Record<string, import('./score.js').Progress>} */ progress = {}) {
  const night = nightOf(date, site)
  const rows = night ? clearTargets(targets, { site, trees, rig, filters: FILTERS, night, progress }) : []
  return { night, rows }
}
const evening = (/** @type {string} */ date, ticked = true, site = chicago) => ({ date, ticked, found: found(date, site) })
const ids = (/** @type {ClearTarget[]} */ rows) => rows.map(({ target }) => target.id)

describe('nightsFrom', () => {
  test.each([
    ['one night', '2027-01-05', '2027-01-05', ['2027-01-05']],
    ['an end before the start', '2027-01-05', '2027-01-04', ['2027-01-05']],
    ['the end of a year', '2026-12-30', '2027-01-02', ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']],
    ['the end of a leap February', '2028-02-28', '2028-03-01', ['2028-02-28', '2028-02-29', '2028-03-01']],
    ['no date', '', '2027-01-05', []],
  ])('%s', (_, first, last, dates) => {
    expect(nightsFrom(first, last)).toEqual(dates)
  })
  test('stops at 14', () => {
    expect(nightsFrom('2027-01-05', '2027-01-18')).toHaveLength(14)
    const dates = nightsFrom('2027-01-05', '2028-01-05')
    expect(dates).toHaveLength(MAX_NIGHTS)
    expect(dates.at(-1)).toBe('2027-01-18')
  })
})

describe('eveningsOf', () => {
  test('ticks every night but those unticked by hand', () => {
    const run = { last: '2027-01-07', ticks: { '2027-01-06': false, '2027-01-07': true, '2027-02-01': false } }
    expect(eveningsOf('2027-01-05', run)).toEqual([
      { date: '2027-01-05', ticked: true },
      { date: '2027-01-06', ticked: false },
      { date: '2027-01-07', ticked: true },
    ])
  })
  test('a forecast ticks the clear nights, and never changes one set by hand', () => {
    const run = { last: '2027-01-10', ticks: { '2027-01-06': true, '2027-01-07': false } }
    const clouds = { '2027-01-05': 80, '2027-01-06': 90, '2027-01-07': 0, '2027-01-08': 30, '2027-01-09': null }
    expect(eveningsOf('2027-01-05', run, clouds)).toEqual([
      { date: '2027-01-05', ticked: false, cloud: 80 },
      { date: '2027-01-06', ticked: true, cloud: 90 },
      { date: '2027-01-07', ticked: false, cloud: 0 },
      { date: '2027-01-08', ticked: true, cloud: 30 },
      // With no forecast, a night starts as it does without one.
      { date: '2027-01-09', ticked: true, cloud: null },
      { date: '2027-01-10', ticked: true },
    ])
    expect(run.ticks).toEqual({ '2027-01-06': true, '2027-01-07': false })
  })
  test('one night stays ticked, whatever the forecast', () => {
    expect(eveningsOf('2027-01-05', undefined, { '2027-01-05': 100 })).toEqual([{ date: '2027-01-05', ticked: true }])
  })
  test('a run that is over, or no run, is one ticked night', () => {
    const one = [{ date: '2027-01-08', ticked: true }]
    expect(eveningsOf('2027-01-08', { last: '2027-01-08', ticks: { '2027-01-08': false } })).toEqual(one)
    expect(eveningsOf('2027-01-08', undefined)).toEqual(one)
    expect(eveningsOf('', { last: '2027-01-08', ticks: {} })).toEqual([])
  })
})

test('moving the first night moves the last by as much', () => {
  const ticks = { '2027-01-06': false }
  const moved = (/** @type {string} */ last, /** @type {string} */ from, /** @type {string} */ to) =>
    movedRun({ last, ticks }, { from, to })
  expect(moved('2027-01-01', '2026-12-28', '2027-01-05')).toEqual({ last: '2027-01-09', ticks })
  expect(moved('2027-01-09', '2027-01-05', '2027-01-04')).toEqual({ last: '2027-01-08', ticks })
  // One that is over doesn't come back.
  expect(moved('2027-01-05', '2027-01-05', '2027-01-06')).toBeNull()
  expect(moved('2027-01-01', '2027-01-05', '2027-01-06')).toBeNull()
})

describe('totalNights', () => {
  test.each([
    ['January, one night unticked', ['2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09'], ['2027-01-07']],
    ['a year’s end', ['2026-12-31', '2027-01-01'], []],
    ['clocks going back', ['2027-11-05', '2027-11-06', '2027-11-07'], []],
    ['a full moon', ['2027-01-21', '2027-01-22', '2027-01-23'], []],
  ])('adds up each single night’s own list: %s', (_, dates, off) => {
    const run = dates.map((date) => evening(date, !off.includes(date)))
    const totals = totalNights(targets, run)
    const singles = run.map(({ ticked, found: { rows } }) => (ticked ? rows : []))
    expect(new Set(ids(totals))).toEqual(new Set(singles.flatMap(ids)))
    for (const { target, nights, score, windows } of totals) {
      const each = singles.map((rows) => rows.find((row) => row.target.id === target.id))
      const minutes = each.map((row) => (row ? availableMinutes(row) : 0))
      expect(nights.map((night) => night.minutes)).toEqual(minutes.map((n, i) => (run[i]?.ticked ? n : null)))
      expect(availableMinutes({ windows })).toBe(minutes.reduce((sum, n) => sum + n, 0))
      const scores = each.flatMap((row) => row?.score.total ?? [])
      expect(score.total).toBeCloseTo(scores.reduce((sum, n) => sum + n, 0) / scores.length)
    }
    // The most clear time times score first, added up night by night (D-45).
    const sum = (/** @type {string} */ id) =>
      singles
        .flatMap((rows) => rows.filter((row) => row.target.id === id))
        .reduce((total, row) => total + availableMinutes(row) * row.score.total, 0)
    const sums = ids(totals).map(sum)
    expect(sums).toEqual(sums.toSorted((a, b) => b - a))
  })

  /** A row for a target made up from its hours and score on one night. */
  const made = (/** @type {string} */ id, /** @type {number} */ hours, /** @type {number} */ score) => {
    const [row] = found('2027-01-08').rows
    const [window] = row?.windows ?? []
    if (!row || !window) throw new Error('nothing clear')
    return {
      ...row,
      target: { ...row.target, id },
      windows: [{ ...window, minutes: hours * 60 }],
      // All but the 10 points of an unfinished project.
      score: { rated: true, total: score, parts: { clearTime: 0, frameFit: score - 10, signal: 0, altitude: 0, project: 10 } },
    }
  }
  /** The order of a run whose nights have these rows, listing the targets as first met. */
  const ordered = (
    /** @type {{ ticked?: boolean, rows: ClearTarget[] }[]} */ nights,
    /** @type {Record<string, import('./score.js').Progress>} */ progress = {},
  ) => {
    const listed = new Map(nights.flatMap(({ rows }) => rows).map(({ target }) => [target.id, target]))
    const run = nights.map(({ ticked = true, rows }, i) => ({
      date: `2027-01-0${i + 5}`,
      ticked,
      found: { night: null, rows },
    }))
    return ids(totalNights([...listed.values()], run, progress))
  }

  test('a better score outweighs more hours when their product is larger (D-45)', () => {
    const night = { rows: [made('long', 8, 40), made('suited', 5, 90)] }
    expect(ordered([night, night])).toEqual(['suited', 'long'])
  })

  test('each night’s hours go with that night’s score, not the average', () => {
    // 8 h at 90 and 2 h at 30 make 780. 5 h at 62 twice makes 620, with the same hours and a higher average.
    expect(
      ordered([
        { rows: [made('even', 5, 62), made('lopsided', 8, 90)] },
        { rows: [made('even', 5, 62), made('lopsided', 2, 30)] },
      ]),
    ).toEqual(['lopsided', 'even'])
  })

  test('a night unticked, or without the target, adds nothing', () => {
    const rows = [made('once', 5, 80), made('twice', 3, 80)]
    const again = [made('twice', 3, 80)]
    expect(ordered([{ rows }, { rows: again }, { rows: [] }])).toEqual(['twice', 'once'])
    expect(ordered([{ rows }, { rows: [] }, { rows: again, ticked: false }])).toEqual(['once', 'twice'])
  })

  test('a goal reached lowers what each night is worth', () => {
    const night = { rows: [made('done', 5, 80), made('open', 5, 75)] }
    expect(ordered([night, night])).toEqual(['done', 'open'])
    expect(ordered([night, night], { done: { hours: 9, goalHours: 8 } })).toEqual(['open', 'done'])
  })

  test('targets level in hours times score go by more hours', () => {
    const night = { rows: [made('short', 4, 90), made('long', 6, 60)] }
    expect(ordered([night, night])).toEqual(['long', 'short'])
  })

  test('one ticked night goes by score, however few the hours', () => {
    expect(ordered([{ rows: [made('long', 8, 40), made('suited', 2, 90)] }, { rows: [], ticked: false }])).toEqual([
      'suited',
      'long',
    ])
  })

  test('one ticked night keeps today’s list, scores and order, with hours and goals', () => {
    const progress = { ngc2237: { hours: 12, goalHours: 10 }, ic443: { hours: 3 } }
    const today = found('2027-01-08', chicago, progress).rows
    const rows = totalNights(targets, [evening('2027-01-08'), evening('2027-01-09', false)], progress)
    expect(ids(rows)).toEqual(ids(today))
    expect(rows.map(({ score }) => score)).toEqual(today.map(({ score }) => score))
    expect(rows.find(({ target }) => target.id === 'ngc2237')?.progress).toEqual(progress.ngc2237)
  })

  test('a galaxy counts only on the nights the moon lets it', () => {
    const row = totalNights(targets, [evening('2027-01-08'), evening('2027-01-22')]).find(({ target }) => target.id === 'm81')
    expect(row?.nights[0]?.minutes).toBeGreaterThan(90)
    expect(row?.nights[1]?.minutes).toBe(0)
  })

  test('a night with no darkness adds nothing', () => {
    // Near 48.6° north, twilight lasts all night at midsummer and stops doing so in July.
    const north = { ...chicago, lat: 49 }
    const run = [evening('2027-06-21', true, north), evening('2027-07-20', true, north)]
    expect(run.map(({ found: { night } }) => !!night)).toEqual([false, true])
    const rows = totalNights(targets, run)
    expect(rows.length).toBeGreaterThan(0)
    for (const { nights } of rows) expect(nights[0]?.minutes).toBe(0)
    expect(totalNights(targets, run.slice(0, 1))).toEqual([])
  })

  test('has nothing with no night ticked, and none at all', () => {
    expect(totalNights(targets, [evening('2027-01-08', false)])).toEqual([])
    expect(totalNights(targets, [])).toEqual([])
  })

  test('targets level in time and score keep the list’s order', () => {
    const [row] = found('2027-01-08').rows
    if (!row) throw new Error('nothing clear')
    const twins = ['b', 'a'].map((id) => ({ ...row, target: { ...row.target, id } }))
    const run = ['2027-01-08', '2027-01-09'].map((date, i) => ({
      date,
      ticked: true,
      found: { night: null, rows: i ? twins.toReversed() : twins },
    }))
    expect(ids(totalNights(twins.map(({ target }) => target), run))).toEqual(['b', 'a'])
  })
})
