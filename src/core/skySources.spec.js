import { describe, expect, test } from 'vitest'
import { SEEING_NONE, seeingRow } from './seeing.js'
import { skyFrom, sourcesFor } from './skySources.js'

const HOUR = 3_600_000
const now = Date.parse('2027-01-05T18:20Z')
const chicago = { lat: 41.9, lon: -87.6 }
/** Dark for 4 hours, from midnight in Greenwich on the 6th, or so many days later. */
const dark = (day = 0) => {
  const from = Date.parse('2027-01-06T00:00Z') + day * 24 * HOUR
  return { start: new Date(from), end: new Date(from + 3 * HOUR) }
}
const night = dark()
const hoursOf = (/** @type {{ start: Date }} */ { start }) => [0, 1, 2, 3].map((i) => +start + i * HOUR)

/** @typedef {import('./astrospheric.js').HeldOwn} HeldOwn */
/** An answer from 5 minutes ago with the same values for each hour of the night. */
const held = (/** @type {import('./astrospheric.js').Values} */ values = [20, 8, 3], more = {}) =>
  /** @type {HeldOwn} */ ({
    ...chicago,
    tried: now - 300_000,
    fetched: now - 300_000,
    credits: 96500,
    hours: Object.fromEntries(hoursOf(night).map((hour) => [hour, values])),
    ...more,
  })
const own = (/** @type {HeldOwn | null} */ saved, /** @type {import('./astrospheric.js').OwnFailure | null} */ failure = null) => ({ held: saved, failure })

/** Open-Meteo's, two hours old, with 50% cloud and clean air. */
const forecast = {
  ...chicago,
  fetched: now - 2 * HOUR,
  first: +night.start - 24 * HOUR,
  cloud: Array(16 * 24).fill(50),
  haze: Array(16 * 24).fill(0.05),
  hazeFetched: now - 2 * HOUR,
}
const canada = (/** @type {number | null} */ value = 2) => ({
  row: seeingRow(night, () => value, SEEING_NONE.connection),
  fetched: value === null ? null : now - 3 * HOUR,
})
const sky = (/** @type {Partial<Parameters<typeof skyFrom>[0]>} */ given) => {
  const shown = skyFrom({ night, now, own: own(held()), forecast, canada: null, ...given })
  return { note: shown?.note, rows: Object.fromEntries((shown?.rows ?? []).map(({ label, summary }) => [label, summary])) }
}

describe('with an answer for the night', () => {
  test('all three rows are Astrospheric’s and say so, with its age and the credits left', () => {
    expect(sky({})).toEqual({
      note: 'Astrospheric fetched 5 minutes ago, with 96,500 credits left this month.',
      rows: {
        Cloud: '20%. From Astrospheric.',
        Transparency: 'above average, 8. Lower is better. From Astrospheric.',
        Seeing: 'average, 3 of 5. From Astrospheric.',
      },
    })
  })
  test('nothing else is needed, whether or not Canada’s is held', () => {
    expect(sourcesFor(night, own(held()), now)).toEqual({ needs: { haze: false, seeing: false }, why: null })
    expect(sky({ canada: canada() }).rows.Seeing).toContain('From Astrospheric.')
  })
  test('it needs nothing from Open-Meteo, so that failing changes no row', () => {
    expect(sky({ forecast: null }).rows).toEqual(sky({}).rows)
  })
  test('hours before the first answer are empty, not filled from elsewhere', () => {
    const [first, ...rest] = hoursOf(night)
    const late = held([20, 8, 3], { hours: Object.fromEntries(rest.map((hour) => [hour, [20, 8, 3]])) })
    const shown = skyFrom({ night, now: Number(first) + 2 * HOUR, own: own(late), forecast, canada: canada() })
    for (const row of shown?.rows ?? []) {
      expect(row.cells[0]).toMatchObject({ text: '', band: null })
      expect(row.summary).toContain('no forecast for part of the night')
      expect(row.summary).toContain('From Astrospheric.')
    }
  })
  test('a variable it left out comes from the free source, and the screen says why', () => {
    const some = own(held([20, null, null]))
    expect(sourcesFor(night, some, now).needs).toEqual({ haze: true, seeing: true })
    const { rows, note } = sky({ own: some, canada: canada() })
    expect(rows).toEqual({
      Cloud: '20%. From Astrospheric.',
      Transparency: 'good, 84%. Higher is better. From Open-Meteo.',
      Seeing: 'poor, 2 of 5. From Canada’s weather service.',
    })
    expect(note).toBe(
      'Astrospheric gave no transparency or seeing for this night. Astrospheric fetched 5 minutes ago, with 96,500 credits left this month. Open-Meteo fetched 2 hours ago. Seeing fetched 3 hours ago.',
    )
  })
})

describe('without one, the free sources fill every row and the screen says why', () => {
  const free = {
    Cloud: '50%. From Open-Meteo.',
    Transparency: 'good, 84%. Higher is better. From Open-Meteo.',
    Seeing: 'poor, 2 of 5. From Canada’s weather service.',
  }
  test.each([
    ['connection', 'Astrospheric couldn’t be reached.'],
    ['answer', 'Astrospheric sent no usable answer.'],
    ['refused', 'Astrospheric didn’t accept this key.'],
    ['credits', 'Astrospheric says this key has no credits left.'],
    ['busy', 'Astrospheric is taking no more requests for now.'],
    ['outside', 'Astrospheric doesn’t cover this place.'],
  ])('%s', (failure, why) => {
    for (const saved of [null, held()]) {
      const failed = own(saved, /** @type {any} */ (failure))
      expect(sourcesFor(night, failed, now).needs).toEqual({ haze: true, seeing: true })
      const { rows, note } = sky({ own: failed, canada: canada() })
      expect(rows).toEqual(free)
      expect(note).toBe(`${why} Open-Meteo fetched 2 hours ago. Seeing fetched 3 hours ago.`)
    }
  })
  test('a failure with no free forecast held leaves the last answer, and says that too', () => {
    const { rows, note } = sky({ own: own(held(), 'connection'), forecast: { ...forecast, haze: undefined }, canada: canada(null) })
    expect(rows.Cloud).toBe(free.Cloud)
    expect(rows.Transparency).toBe('above average, 8. Lower is better. From Astrospheric.')
    expect(rows.Seeing).toBe('average, 3 of 5. From Astrospheric.')
    expect(note).toMatch(/^Astrospheric couldn’t be reached\. Astrospheric fetched 5 minutes ago/)
  })
  test('past its reach, and for a night its answer stops short of', () => {
    const far = dark(5)
    expect(sourcesFor(far, own(held()), now)).toEqual({
      needs: { haze: true, seeing: true },
      why: 'Astrospheric doesn’t reach the end of this night. It goes about 3 days ahead.',
    })
    const short = held([20, 8, 3], { hours: Object.fromEntries(hoursOf(night).slice(0, 3).map((hour) => [hour, [20, 8, 3]])) })
    expect(sky({ own: own(short), canada: canada() }).rows).toEqual(free)
  })
  test('a night that is over', () => {
    expect(sourcesFor(dark(-1), own(held()), now).why).toBe('Astrospheric has nothing saved for this night, which is over.')
  })
  test('with no agreement to Canada’s there is no seeing row, and nothing stands in for it', () => {
    expect(Object.keys(sky({ own: own(null, 'refused') }).rows)).toEqual(['Cloud', 'Transparency'])
  })
})

test('before the first answer, and while one is due, nothing more is asked of the free sources', () => {
  for (const saved of [null, held([1, 1, 1], { hours: {}, tried: now - HOUR })]) {
    expect(sourcesFor(night, own(saved), now)).toEqual({ needs: { haze: false, seeing: false }, why: 'Asking Astrospheric.' })
  }
  expect(sky({ own: own(null) }).rows.Cloud).toBe('50%. From Open-Meteo.')
})

test('with nothing held from anyone, there is still a word on why', () => {
  expect(skyFrom({ night, now, own: own(null, 'refused'), forecast: null, canada: null })).toEqual({
    rows: [],
    note: 'Astrospheric didn’t accept this key.',
  })
})

test('a row with no forecast names no source', () => {
  const { rows } = sky({ own: own(null, 'busy'), forecast: { ...forecast, haze: undefined }, canada: canada(null) })
  expect(rows.Transparency).toBe('No forecast: no haze has been fetched yet')
  expect(rows.Seeing).toBe(SEEING_NONE.connection)
})
