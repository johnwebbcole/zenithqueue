import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import HorizonTrace from './HorizonTrace.svelte'
import TraceAim from './TraceAim.svelte'
import TraceStrip from './TraceStrip.svelte'

const noop = () => {}
const site = { name: 'Chicago', lat: 41.9, lon: -87.6, elevM: 180, tz: 'America/Chicago' }
const flat = (/** @type {{ body: string }} */ { body }) => body.replace(/<!--.*?-->/g, '').replace(/\s+/g, ' ')

test('starts by saying what happens, with the camera still off', () => {
  const html = flat(render(HorizonTrace, { props: { site, hasMask: false, onsave: noop, oncancel: noop } }))
  expect(html).toContain('clear or cloudy, and needs no moon or stars')
  // Before anything can go wrong, how to put it right.
  expect(html).toContain('choose Pause and mark over it')
  expect(html).toContain('never saved or sent')
  expect(html).toMatch(/>Start<\/button>/)
  expect(html).not.toContain('<video')
})

test('a later check says it is optional, with the tree line ready as it is', () => {
  const line = [{ az: 0, alt: 10 }]
  const html = flat(render(HorizonTrace, { props: { site, line, hasMask: true, onsave: noop, oncancel: noop } }))
  expect(html).toContain('>Check north (optional)</h2>')
  expect(html).toContain('ready to use as it is')
  expect(html).toContain('Stand where you traced it')
  expect(html).toContain('Never point the camera at the sun')
  expect(html).toMatch(/>Start<\/button>/)
  expect(html).not.toContain('<video')
})

const aim = (/** @type {Partial<import('svelte').ComponentProps<typeof TraceAim>>} */ props) =>
  flat(render(TraceAim, { props: { direction: null, canMark: true, onaim: noop, onmark: noop, ...props } }))

test('reads out where the phone points', () => {
  expect(aim({ direction: { heading: 143.2, height: 31.8 } })).toContain('Direction 143° (southeast), 32° high')
  expect(aim({ direction: { heading: null, height: 89 } })).toContain('Direction not known this close to straight up')
  expect(aim({})).toContain('Direction not known yet')
})

test('Mark is off until there is a picture to mark on', () => {
  expect(aim({ direction: { heading: 143, height: 32 } })).toMatch(/<button[^>]* disabled[^>]*>Mark<\/button>/)
})

test('Mark is gone while there is nothing to mark yet', () => {
  expect(aim({ hideMark: true })).not.toContain('Mark</button>')
})

test('the strip says how much is still missing, and hatches it, past north too', () => {
  const props = { points: [{ az: 100, alt: 20 }, { az: 200, alt: 20 }], heading: null, missing: [{ from: 350, to: 20 }] }
  const html = flat(render(TraceStrip, { props }))
  expect(html).toContain('with 30° still missing')
  expect(html.match(/fill="url\(#[^"]*blank\)"/g)).toHaveLength(2)
})

test('the strip draws no trees until there is a mark', () => {
  const strip = (/** @type {{ az: number, alt: number }[]} */ points) =>
    flat(render(TraceStrip, { props: { points, heading: null } }))
  expect(strip([])).not.toContain('<polygon')
  expect(strip([{ az: 10, alt: 20 }])).toContain('<polygon')
})
