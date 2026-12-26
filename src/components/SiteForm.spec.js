import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import SiteForm from './SiteForm.svelte'

const onsave = () => {}

test('shows the saved site', () => {
  const site = { name: 'Sydney', lat: -33.87, lon: 151.21, elevM: 58, tz: 'Australia/Sydney' }
  const { body } = render(SiteForm, { props: { site, onsave } })
  expect(body).toContain('value="-33.87"')
  expect(body).toContain('Saved: Sydney')
})

test('offers an empty form when no site is saved', () => {
  const { body } = render(SiteForm, { props: { site: null, onsave } })
  expect(body).toContain('Use this device’s location')
  expect(body).not.toContain('Saved:')
})
