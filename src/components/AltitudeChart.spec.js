import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import AltitudeChart from './AltitudeChart.svelte'

const at = (/** @type {string} */ time) => new Date(`2027-01-09T${time}:00-06:00`)

test('the key names the five marks, each with a sample drawn like the chart’s', () => {
  const props = {
    curve: [{ time: at('00:00'), alt: 50, treeAlt: 20, limit: 30 }],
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
