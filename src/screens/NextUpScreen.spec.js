import { render } from 'svelte/server'
import { expect, test, vi } from 'vitest'

// The screen reads what is saved on this device as soon as it is imported. A city center and an open
// horizon, with the FLT 91 set up on the night of January 8.
vi.hoisted(() => {
  const saved = /** @type {Record<string, string>} */ ({
    'zenithqueue.settings': JSON.stringify({
      site: { name: 'Chicago', lat: 41.8781, lon: -87.6298, elevM: 180, tz: 'America/Chicago' },
      horizons: [{ id: 'open', name: 'Open', points: [{ az: 0, alt: 0 }] }],
      horizonId: 'open',
    }),
    'zenithqueue.nights': '[{"date":"2027-01-08","rigId":"f4","seeing":"average"}]',
  })
  vi.stubGlobal('localStorage', { getItem: (/** @type {string} */ key) => saved[key] ?? null, setItem: () => {} })
})

const { default: NextUpScreen } = await import('./NextUpScreen.svelte')

test('says which way the current target is now', () => {
  vi.useFakeTimers({ now: new Date('2027-01-08T22:00:00-06:00') })
  const body = render(NextUpScreen).body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
  expect(body).toMatch(/In the (north|south|east|west)\w*, \d+° up/)
  vi.useRealTimers()
})
