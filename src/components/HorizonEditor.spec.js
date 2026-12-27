import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import HorizonEditor from './HorizonEditor.svelte'

const noop = () => {}
const body = (/** @type {{ az: number, alt: number }[]} */ points) =>
  render(HorizonEditor, { props: { points, onsave: noop, oncancel: noop } }).body.replace(/\s+/g, ' ')

// Made-up trees.
test('has a named button for each point, and Undo off until something changes', () => {
  const html = body([{ az: 90, alt: 20 }, { az: 200, alt: 35.25 }])
  expect(html).toContain('aria-label="Point at direction 90° (east), 20° high"')
  expect(html).toContain('aria-label="Point at direction 200° (south), 35.3° high"')
  expect(html).toMatch(/<button[^>]*disabled[^>]*>Undo</)
  expect(html).toContain('>Save<')
  expect(html).toContain('>Cancel<')
  expect(html).not.toContain('This mask has')
})

test('says when a mask with too many points to drag has been thinned out', () => {
  const dense = Array.from({ length: 360 }, (_, az) => ({ az, alt: az < 180 ? 10 : 30 }))
  expect(body(dense)).toMatch(/This mask has 360 points\. \d+ are shown, within 0\.5° of it\./)
})
