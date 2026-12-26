import { describe, expect, it } from 'vitest'
import { astrobinSearch } from './astrobin.js'

/** What AstroBin is asked to look for. */
const asked = (/** @type {string} */ address) => new URL(address).searchParams.get('q')

describe('astrobinSearch', () => {
  it('searches AstroBin for the name and the filter', () => {
    const address = astrobinSearch('Heart Nebula', 'L-eXtreme')
    expect(address).toMatch(/^https:\/\/www\.astrobin\.com\/search\/\?q=/)
    expect(asked(address)).toBe('Heart Nebula L-eXtreme')
  })
  it.each(['Sh2-101 & friends', 'Barnard’s Loop', 'Name #1 ?x=1', '50% / more+less'])('keeps %s whole', (name) => {
    const address = astrobinSearch(name)
    expect(asked(address)).toBe(name)
    expect([...new URL(address).searchParams.keys()]).toEqual(['q'])
  })
})
