import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import { rotationMatrix } from '../core/trace.js'
import { beginTrace, traceStep } from '../core/traceSession.js'
import { tripodGuide } from '../core/tripod.js'
import HorizonTrace from './HorizonTrace.svelte'
import TraceAim from './TraceAim.svelte'
import TraceRecording from './TraceRecording.svelte'
import TraceStrip from './TraceStrip.svelte'
import TraceTripod from './TraceTripod.svelte'
import TraceTripodAsk from './TraceTripodAsk.svelte'

const noop = () => {}
const site = { name: 'Chicago', lat: 41.9, lon: -87.6, elevM: 180, tz: 'America/Chicago' }
const flat = (/** @type {{ body: string }} */ { body }) => body.replace(/<!--.*?-->/g, '').replace(/\s+/g, ' ')

test('starts by saying what happens, with the camera still off', () => {
  const html = flat(render(HorizonTrace, { props: { site, hasMask: false, onsave: noop, oncancel: noop } }))
  expect(html).toContain('clear or cloudy, and needs no moon or stars')
  // Before anything can go wrong, how to put it right.
  expect(html).toContain('choose Pause and mark over it')
  expect(html).toContain('never saved or sent')
  // Recording is offered, and off.
  expect(html).toMatch(/<input type="checkbox"(?![^>]*checked)[^>]*> Record this trace/)
  // Either way of holding it is one tap.
  expect(html).toMatch(/>In my hand<\/button>.*>On a tripod<\/button>/)
  expect(html).not.toContain('<video')
})

test('a later check says it is optional, with the tree line ready as it is', () => {
  const line = [{ az: 0, alt: 10 }]
  const html = flat(render(HorizonTrace, { props: { site, line, hasMask: true, onsave: noop, oncancel: noop } }))
  expect(html).toContain('>Check north (optional)</h2>')
  expect(html).toContain('ready to use as it is')
  expect(html).toContain('Stand where you traced it')
  expect(html).toContain('Never point the camera at the sun')
  expect(html).not.toContain('Record this trace')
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

/** @typedef {import('../core/traceSession.js').TraceSession} TraceSession */

/** On a tripod and pointed that way for a while, in a step. */
const onTripod = (/** @type {TraceSession['step']} */ step, heading = 0, /** @type {Partial<TraceSession>} */ more = {}) => {
  const started = traceStep(beginTrace(site, new Date('2027-06-21T16:00:00Z')), { type: 'start', tripod: true })
  const matrix = rotationMatrix(-heading, 100, 0)
  const recent = Array.from({ length: 30 }, (_, i) => ({ t: i * 50, heading, height: 10, matrix }))
  return { ...started, step, recent, ...more }
}
const panel = (/** @type {TraceSession} */ session) =>
  flat(render(TraceTripod, { props: { session, guide: tripodGuide(session), missing: [{ from: 90, to: 0 }], covered: 90 } }))

test('on a tripod, level is said in words, beside the bubble', () => {
  const html = panel(onTripod('level'))
  expect(html).toContain('>Level</p>')
  expect(html).toContain('class="bubble')
})

test('each step on a tripod is one short line', () => {
  /** @type {[TraceSession, string][]} */
  const steps = [
    [onTripod('clamp'), 'Clamp the phone'],
    [onTripod('level'), 'Straighten the phone'],
    [onTripod('tilt'), 'Face your tallest trees'],
    [onTripod('point-north', 37), 'Turn the head to north'],
    [onTripod('point-north'), 'Remember this spot'],
    [onTripod('sweep'), 'Turn slowly to the right'],
    [onTripod('close'), 'Stop on your spot'],
  ]
  for (const [session, title] of steps) {
    expect(panel(session)).toContain(`>${title}</p>`)
    expect(title.length).toBeLessThan(31)
  }
  expect(panel(onTripod('point-north', 37))).toContain('Turn left 37°')
})

test('the ring says how much is done, and where the phone faces', () => {
  expect(panel(onTripod('sweep', 90))).toContain('aria-label="90° of 360° done, now facing east"')
})

test('north lost, and a compass that moved, are each explained with a way on', () => {
  const ask = (/** @type {TraceSession} */ session, canFinish = false) =>
    flat(render(TraceTripodAsk, { props: { session, canFinish, gaps: [], send: noop } }))
  const { tripod } = onTripod('sweep')
  if (!tripod) throw new Error('Not on a tripod')
  const lost = onTripod('find-north', 0, { tripod: { ...tripod, lost: true } })
  expect(ask(lost)).toMatch(/North was lost.*>Start over</)
  expect(ask(lost)).not.toContain('Finish with')
  expect(ask(lost, true)).toContain('Finish with what it has')
  const moved = onTripod('close', 0, { tripod: { ...tripod, moved: -14.2 } })
  expect(ask(moved)).toMatch(/The compass moved 14°.*>Keep it<.*>Trace again</)
})

test('a recording says how long and large it is, what it shows, and what is missing', () => {
  const recorded = { files: [new File(['{}'], 'zenithqueue-trace-a.json')], ran: 65_000, bytes: 21_000_000, noVideo: false, full: false }
  const sheet = (/** @type {Partial<typeof recorded>} */ more = {}) =>
    flat(render(TraceRecording, { props: { recorded: { ...recorded, ...more }, onclose: noop } }))
  expect(sheet()).toMatch(/1 minute 5 seconds, 21 MB.*show your yard.*>Save recording<.*>Drop it</)
  expect(sheet()).not.toContain('without video')
  expect(sheet({ noVideo: true })).toContain('without video')
  expect(sheet({ full: true })).toContain('stopped when it was full')
})
