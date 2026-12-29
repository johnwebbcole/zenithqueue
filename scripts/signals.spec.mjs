import { describe, expect, test } from 'vitest'
import { differingSignals, signalsText } from './signals.mjs'

const source = {
  name: 'Made-up survey',
  credit: 'Maps by nobody.',
  url: 'https://example.com/',
  license: 'CC BY-NC-SA 4.0',
  licenseUrl: 'https://example.com/license',
}

/** @param {Record<string, object>} targets */
const pack = (targets) => ({ sources: { nsns: source }, targets })

const MADE = pack({
  m2: { signal: { sii: 0.3, ha: 1, oiii: 0.5 }, rayleighs: { ha: 900 } },
  m1: { signal: { ha: 0.25, oiii: 0, sii: 0.1 } },
  south: { fallback: 'Not surveyed.' },
})

describe('signalsText', () => {
  test('writes each measured target, sorted by id, with the source, credit and license', () => {
    const file = JSON.parse(signalsText(MADE))
    expect(file).toMatchObject({ source: 'nsns', ...source })
    expect(Object.keys(file.targets)).toEqual(['m1', 'm2'])
    expect(Object.entries(file.targets.m2)).toEqual([
      ['ha', 1],
      ['oiii', 0.5],
      ['sii', 0.3],
    ])
  })
  test('gives each target a line of its own, and ends with one', () => {
    const text = signalsText(MADE)
    expect(text).toContain('\n    "m1": {"ha": 0.25, "oiii": 0, "sii": 0.1},\n')
    expect(text.endsWith('}\n')).toBe(true)
  })
  test('stops on a pack with no measurements', () => {
    expect(() => signalsText(pack({ south: {} }))).toThrow(/no measured brightness/i)
  })
  test('stops on a pack without the survey’s terms', () => {
    expect(() => signalsText({ sources: {}, targets: MADE.targets })).toThrow(/nsns/)
  })
})

describe('differingSignals', () => {
  const committed = JSON.parse(signalsText(MADE))
  test('finds none in the pack the file was made from', () => {
    expect(differingSignals(MADE, committed)).toEqual([])
  })
  test('names a changed, an added and a lost target', () => {
    const other = pack({
      m1: { signal: { ha: 0.26, oiii: 0, sii: 0.1 } },
      m3: { signal: { ha: 1, oiii: 1, sii: 1 } },
    })
    expect(differingSignals(other, committed)).toEqual(['m1', 'm2', 'm3'])
  })
})
