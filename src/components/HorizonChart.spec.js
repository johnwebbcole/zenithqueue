import { render } from 'svelte/server'
import { expect, it } from 'vitest'
import HorizonChart from './HorizonChart.svelte'

const points = [
  { az: 0, alt: 20 },
  { az: 180, alt: 20 },
]

it('draws a 20° tree line at the right height', () => {
  const { body } = render(HorizonChart, { props: { points } })
  // Two units per degree, up from the horizon at 180.
  expect(body).toContain('points="0,180 0,140 2,140')
  expect(body).toContain('720,140 720,180"')
})

it('labels the compass with north at both ends', () => {
  const { body } = render(HorizonChart, { props: { points } })
  const labels = [...body.matchAll(/text-anchor="middle"[^>]*>([^<]+)</g)].map(([, name]) => name)
  expect(labels).toEqual(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N'])
})
