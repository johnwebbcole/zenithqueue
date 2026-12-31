import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import { FILTERS, RIGS } from '../data/gear.js'
import NightTimeline from './NightTimeline.svelte'

const at = (/** @type {string} */ time) => new Date(`2027-01-09T${time}:00-06:00`)
const night = { start: at('00:00'), end: at('05:00') }

/** One target planned from midnight. */
const show = (/** @type {string} */ end, flip = '') => {
  const block = { targetId: 'a', filter: 'l-pro', start: at('00:00'), end: at(end), endsBecause: 'trees' }
  const plan = /** @type {import('../core/tonightPlan.js').RigPlan} */ (
    /** @type {unknown} */ ({
      rig: RIGS[0],
      blocks: [flip ? { ...block, flipAt: at(flip) } : block],
      candidates: [{ target: { id: 'a', names: ['Crab Nebula'] }, windows: [], mosaic: false }],
    })
  )
  const { body } = render(NightTimeline, { props: { plan, filters: FILTERS, night, tz: 'America/Chicago' } })
  return { body, text: body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ') }
}

test('a flip is marked on the bar and given in words', () => {
  const { body, text } = show('03:00', '01:30')
  // An hour and a half into five.
  expect(body).toMatch(/class="flip[^"]*" style="left: 30%/)
  expect(text).toContain('Flips at 1:30 AM')
  expect(text).not.toContain('short turn')
})

test('a flip in the middle of a short block is pointed out', () => {
  expect(show('01:40', '00:50').text).toContain('Flips at 12:50 AM, in the middle of a short turn')
})

test('with no flip there is no mark and no words', () => {
  const { body, text } = show('03:00')
  expect(body).not.toContain('class="flip')
  expect(text).not.toContain('Flips')
})

const site = { name: 'Huntsville', lat: 34.7304, lon: -86.5861, elevM: 190, tz: 'America/Chicago' }

/** The chosen scope's chart, with the moon as high as given all night. */
const chart = (/** @type {{ moonAlt?: number, minAltDeg?: number, flip?: string, keyed?: boolean }} */ options = {}) => {
  const { moonAlt = 50, minAltDeg = 40, flip, keyed } = options
  const block = { targetId: 'a', filter: 'l-pro', start: at('00:00'), end: at('03:00'), endsBecause: 'trees' }
  const plan = /** @type {import('../core/tonightPlan.js').RigPlan} */ (
    /** @type {unknown} */ ({
      rig: { ...RIGS[0], minAltDeg },
      blocks: [flip ? { ...block, flipAt: at(flip) } : block],
      candidates: [{ target: { id: 'a', names: ['Crab Nebula'], ra: 83.63, dec: 22.01 }, windows: [], mosaic: false }],
    })
  )
  const moon = {
    curve: [night.start, night.end].map((time) => ({ time, alt: moonAlt })),
    stretches: moonAlt > 0 ? [night] : [],
    lit: 0.5,
  }
  const detail = { site, trees: [{ az: 0, alt: 10 }], moon }
  const props = { plan, filters: FILTERS, night, tz: 'America/Chicago', detail, keyed }
  const { body } = render(NightTimeline, { props })
  const marks = [...body.matchAll(/data-mark="([^"]+)"/g)].map((found) => found[1])
  return { body, marks, text: body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ') }
}

test('the key names every mark and the scope’s own lowest altitude, in place of a sentence', () => {
  const { body, marks, text } = chart({ flip: '01:30' })
  expect(marks).toEqual(['target', 'thick', 'trees', 'moon', 'floor', 'clear', 'planned', 'flip'])
  expect(text).toContain('Lowest altitude, 40°')
  expect(text).not.toContain('Each chart shows')
  expect(body.indexOf('data-mark')).toBeLessThan(body.indexOf('<ol'))
})

test('the key leaves out a moon that stays down, and a flip there isn’t', () => {
  const { marks } = chart({ moonAlt: -20 })
  expect(marks).not.toContain('moon')
  expect(marks).not.toContain('flip')
  expect(marks).toContain('floor')
})

test('with only bars, the key has only the bar’s marks', () => {
  const marks = [...show('03:00', '01:30').body.matchAll(/data-mark="([^"]+)"/g)].map((found) => found[1])
  expect(marks).toEqual(['clear', 'planned', 'flip'])
})

test('the key can be left to the screen around it', () => {
  expect(chart({ keyed: false }).marks).toEqual([])
})

test('the lowest altitude and the moon are named on the chart, in text outside the drawing', () => {
  const labels = (/** @type {string} */ body) =>
    [...body.matchAll(/<span class="chart-label[^>]*>([^<]*)</g)].map((found) => found[1])
  expect(labels(chart().body)).toEqual(['40° lowest', 'Moon'])
  expect(labels(chart({ moonAlt: -20 }).body)).toEqual(['40° lowest'])
})

/** Two targets on the chosen scope, with or without their charts. */
const two = (/** @type {boolean} */ detailed, /** @type {import('../core/forecast.js').SkyRows | null} */ sky = null) => {
  const candidate = (/** @type {string} */ id) => ({
    target: { id, names: [id], ra: 83.63, dec: 22.01 },
    windows: [],
    mosaic: false,
  })
  const block = (/** @type {string} */ id, /** @type {string} */ start, /** @type {string} */ end) => ({
    targetId: id,
    filter: 'l-pro',
    start: at(start),
    end: at(end),
    endsBecause: 'trees',
  })
  const plan = /** @type {import('../core/tonightPlan.js').RigPlan} */ (
    /** @type {unknown} */ ({
      rig: RIGS[0],
      blocks: [block('a', '00:00', '02:00'), block('b', '02:00', '05:00')],
      candidates: [candidate('a'), candidate('b')],
    })
  )
  const moon = { curve: [], stretches: [], lit: 0 }
  const detail = detailed ? { site, trees: [], moon } : undefined
  const { body } = render(NightTimeline, { props: { plan, filters: FILTERS, night, tz: 'America/Chicago', detail, sky } })
  // The key above is a list of its own.
  return body.slice(body.indexOf('<ol')).split('</li>')
}
const count = (/** @type {string} */ body, /** @type {string} */ text) => body.split(text).length - 1

test('each target’s chart has its own axis, with dark and dawn at its ends', () => {
  const [first = '', second = '', after = ''] = two(true)
  for (const row of [first, second]) {
    expect(count(row, 'Dark 12:00 AM')).toBe(1)
    expect(count(row, 'Dawn 5:00 AM')).toBe(1)
    expect(row).toContain('class="hour-lines')
    // Under the bar, and left to the words beside it for a screen reader.
    expect(row.indexOf('class="night-bar')).toBeLessThan(row.indexOf('class="hour-axis'))
    expect(row).toMatch(/class="hour-axis[^>]*aria-hidden="true"/)
  }
  expect(after).not.toContain('hour-axis')
})

test('bars alone have lines each and one axis under the list', () => {
  const [first = '', second = '', after = ''] = two(false)
  for (const row of [first, second]) {
    expect(row).toContain('class="hour-lines')
    expect(row).not.toContain('hour-axis')
  }
  expect(count(after, 'Dark 12:00 AM')).toBe(1)
  expect(count(after, 'Dawn 5:00 AM')).toBe(1)
})

/** The Tadpoles Nebula from Chicago, planned for part of the night of January 8. */
const tadpoles = (/** @type {boolean} */ detailed = true) => {
  const chicago = { name: 'Chicago', lat: 41.8781, lon: -87.6298, elevM: 180, tz: 'America/Chicago' }
  const dark = { start: new Date('2027-01-08T18:16:00-06:00'), end: new Date('2027-01-09T05:38:00-06:00') }
  const block = {
    targetId: 'ic410',
    filter: 'l-pro',
    start: new Date('2027-01-08T20:00:00-06:00'),
    end: new Date('2027-01-09T01:00:00-06:00'),
    endsBecause: 'trees',
  }
  const plan = /** @type {import('../core/tonightPlan.js').RigPlan} */ (
    /** @type {unknown} */ ({
      rig: RIGS[0],
      blocks: [block],
      candidates: [
        { target: { id: 'ic410', names: ['Tadpoles Nebula'], ra: 80.675, dec: 33.36667 }, windows: [], mosaic: false },
      ],
    })
  )
  const moon = { curve: [], stretches: [], lit: 0 }
  const detail = detailed ? { site: chicago, trees: [], moon } : undefined
  const { body } = render(NightTimeline, { props: { plan, filters: FILTERS, night: dark, tz: chicago.tz, detail } })
  return { body, text: body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ') }
}

test('each turn says where it starts and ends, not where the night does', () => {
  // East at dark and northwest at dawn, but the turn runs from 8 PM to 1 AM.
  const { text } = tadpoles()
  expect(text).toContain('From east, 65° up, to west, 54° up')
  expect(text).not.toContain('northwest')
})

test('each chart has compass letters along the top, outside the stretched drawing', () => {
  const { body } = tadpoles()
  const row = body.match(/<div class="compass[\s\S]*?<\/div>/)?.[0] ?? ''
  expect([...row.matchAll(/<span[^>]*>([^<]*)</g)].map((found) => found[1])).toEqual(['E', 'SE', 'S', 'SW', 'W', 'NW'])
  const rows = body.slice(body.indexOf('<ol'))
  expect(rows.indexOf('class="compass')).toBeLessThan(rows.indexOf('<svg'))
})

test('bars alone give no directions', () => {
  const { body, text } = tadpoles(false)
  expect(body).not.toContain('class="compass')
  expect(text).not.toContain('From east')
})

test('each target’s chart has the sky’s rows under its axis, with their age once', () => {
  const cells = [{ from: 0, to: 1, text: '20', band: /** @type {const} */ ('good') }]
  const sky = { rows: [{ label: 'Cloud', cells, summary: '20%' }], note: 'Forecast fetched 2 hours ago.' }
  const [first = '', second = '', after = ''] = two(true, sky)
  for (const row of [first, second]) {
    expect(count(row, 'data-sky="Cloud"')).toBe(1)
    expect(row.indexOf('class="hour-axis')).toBeLessThan(row.indexOf('data-sky'))
  }
  expect(after).not.toContain('data-sky')
  expect(two(true).join('')).not.toContain('data-sky')
  // The bars that compare scopes have no chart to line up with.
  expect(two(false, sky).join('')).not.toContain('data-sky')
})
