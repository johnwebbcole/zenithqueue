import { describe, expect, test } from 'vitest'
import { AGENT_TOOLS } from './agentTools.js'
import { GUIDE, SEEING_BANDS, seeingFor } from './agentGuide.js'
import { CLEAR_PERCENT } from './forecast.js'
import { SEEING } from './suggest.js'

describe('the seeing bands', () => {
  test('each 7Timer code from 1 to 8 maps to one of the app’s values, better seeing first', () => {
    const codes = [1, 2, 3, 4, 5, 6, 7, 8]
    const mapped = codes.map(seeingFor)
    expect(mapped).toEqual(['steady', 'steady', 'steady', 'average', 'average', 'average', 'poor', 'poor'])
    expect(SEEING_BANDS.flatMap(({ from, to }) => codes.filter((code) => code >= from && code <= to))).toEqual(codes)
    expect(SEEING_BANDS.map(({ seeing }) => seeing)).toEqual(SEEING)
  })
  test('any other code maps to nothing', () => {
    for (const code of [0, 9, -1, NaN]) expect(seeingFor(code)).toBeNull()
  })
})

describe('the guide', () => {
  test('gives the app’s own cloud limit', () => {
    expect(GUIDE).toContain(`averaging ${CLEAR_PERCENT}% cloud or less as clear`)
  })
  test('names each seeing band as set_night takes it', () => {
    for (const { from, to } of SEEING_BANDS) expect(GUIDE).toContain(`${from} to ${to}`)
    for (const seeing of SEEING) expect(GUIDE).toContain(`"${seeing}"`)
  })
  test('every tool it names exists', () => {
    const named = GUIDE.match(/\b(get|set|save)_[a-z_]+/g) ?? []
    expect(new Set(named)).toEqual(new Set(['get_setup', 'set_site', 'save_scope', 'save_filter', 'get_night_plan', 'set_night']))
    const tools = AGENT_TOOLS.map(({ name }) => name)
    for (const name of named) expect(tools).toContain(name)
  })
  test('asks for a town, and never for an exact position to be sent (D-48)', () => {
    expect(GUIDE).toContain('Ask the person for the nearest town')
    expect(GUIDE).toContain('Never send a weather service an exact position')
  })
})
