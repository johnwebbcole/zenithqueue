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
  expect(html).toContain('needs no moon or stars')
  expect(html).toContain('never saved or sent')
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

test('the strip draws no trees until there is a mark', () => {
  const strip = (/** @type {{ az: number, alt: number }[]} */ points) =>
    flat(render(TraceStrip, { props: { points, heading: null } }))
  expect(strip([])).not.toContain('<polygon')
  expect(strip([{ az: 10, alt: 20 }])).toContain('<polygon')
})
