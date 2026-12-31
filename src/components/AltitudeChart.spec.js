import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import AltitudeChart from './AltitudeChart.svelte'

const at = (/** @type {string} */ time) => new Date(`2027-01-09T${time}:00-06:00`)

test('the key names the five marks, each with a sample drawn like the chart’s', () => {
  const props = {
    curve: [{ time: at('00:00'), alt: 50, az: 90, treeAlt: 20, limit: 30 }],
    windows: [{ start: at('00:00'), end: at('03:00'), minutes: 180, endsBecause: /** @type {const} */ ('trees') }],
    night: { start: at('00:00'), end: at('05:00') },
    tz: 'America/Chicago',
    limits: { minAltDeg: 40, marginDeg: 2 },
    name: 'Crab Nebula',
  }
  const { body } = render(AltitudeChart, { props })
  const key = body.slice(body.indexOf('<ul'))
  const text = key.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
  for (const label of ['Crab Nebula', 'Clear to shoot', 'Trees in its direction', '2° margin above', 'Lowest altitude, 40°']) {
    expect(text).toContain(label)
  }
  const chart = body.slice(0, body.indexOf('<ul'))
  for (const style of ['mark-target', 'trees', 'mark-margin', 'mark-floor', 'mark-clear-band']) {
    expect(chart).toContain(style)
    expect(key).toContain(style)
  }
})

test('the clear stretch and its sample are pale, leaving thick orange to mean planned', () => {
  const props = {
    curve: [{ time: at('00:00'), alt: 50, az: 90, treeAlt: 20, limit: 30 }],
    windows: [{ start: at('00:00'), end: at('03:00'), minutes: 180, endsBecause: /** @type {const} */ ('trees') }],
    night: { start: at('00:00'), end: at('05:00') },
    tz: 'America/Chicago',
    limits: { minAltDeg: 40, marginDeg: 2 },
    name: 'Crab Nebula',
  }
  const { body } = render(AltitudeChart, { props })
  expect(body).not.toContain('mark-thick')
  expect(body).toMatch(/<polyline [^>]*class="mark-clear mark-pale\b/)
  expect(body.slice(body.indexOf('<ul'))).toMatch(/<line [^>]*class="mark-clear mark-pale\b/)
  // Under the curve, which would otherwise take the pale color and read as a brighter curve.
  expect(body.indexOf('mark-clear mark-pale')).toBeLessThan(body.indexOf('mark-target'))
})

test('the axis labels dark and dawn at its ends', () => {
  const props = {
    curve: [],
    windows: [],
    night: { start: at('00:00'), end: at('05:00') },
    tz: 'America/Chicago',
    limits: { minAltDeg: 40, marginDeg: 2 },
    name: 'Crab Nebula',
  }
  const { body } = render(AltitudeChart, { props })
  expect(body).toMatch(/text-anchor="start"[^>]*>Dark 12:00 AM</)
  expect(body).toMatch(/text-anchor="end"[^>]*>Dawn 5:00 AM</)
  expect(body).toMatch(/text-anchor="middle"[^>]*>2 AM</)
})

test('has compass letters along the top, one for each stretch there is room for', () => {
  // East for two hours, one step southeast, then south.
  const curve = Array.from({ length: 61 }, (_, i) => ({
    time: new Date(+at('00:00') + i * 5 * 60_000),
    alt: 50,
    az: i < 24 ? 90 : i === 24 ? 135 : 180,
    treeAlt: 20,
    limit: 40,
  }))
  const night = { start: at('00:00'), end: at('05:00') }
  const props = { curve, windows: [], night, tz: 'America/Chicago', limits: { minAltDeg: 40, marginDeg: 2 }, name: 'x' }
  const { body } = render(AltitudeChart, { props })
  const letters = [...body.matchAll(/<text[^>]*class="compass[^>]*>([^<]*)</g)].map((found) => found[1])
  expect(letters).toEqual(['E', 'S'])
})
