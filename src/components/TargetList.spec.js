import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import { examplePack } from '../core/fixtures/pack.js'
import { NO_FILTERS } from '../core/gallery.js'
import { toPack } from '../core/pack.js'
import { FILTERS, RIGS } from '../data/gear.js'
import TargetList from './TargetList.svelte'

const huntsville = { name: 'Huntsville', lat: 34.7304, lon: -86.5861, elevM: 190, tz: 'America/Chicago' }
const rig = /** @type {import('../core/gear.js').Rig} */ (RIGS[0])

/** The text on screen for a night, with runs of white space closed up. */
const text = (
  /** @type {Partial<{ site: typeof huntsville, alt: number, date: string } & Record<string, unknown>>} */ options = {},
) => {
  const { site = huntsville, alt = 0, date = '2027-01-08', ...rest } = options
  const props = { ...rest, site, trees: [{ az: 0, alt }], rig, filters: FILTERS, date }
  return render(TargetList, { props }).body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
}

test('lists each target with its type, clock times and why the window ends', () => {
  const body = text()
  expect(body).toContain('Little Dumbbell Nebula')
  expect(body).toContain('Planetary nebula')
  expect(body).toMatch(/\d{1,2}:\d\d [AP]M to \d{1,2}:\d\d [AP]M/)
  expect(body).toContain('ends: too low')
  expect(body).toContain('ends: dawn')
})

test('marks a target larger than the frame', () => {
  expect(text()).toContain('Mosaic')
})

test('says when there is no darkness', () => {
  expect(text({ site: { ...huntsville, lat: 60 }, date: '2027-06-21' })).toContain('never gets fully dark')
})

test('says when nothing is clear long enough', () => {
  expect(text({ alt: 89 })).toContain('Nothing is clear for 90 minutes')
})

test('asks for a date when the field is empty', () => {
  expect(text({ date: '' })).toContain('Choose a date')
})

test('puts the score and filter on each row, highest score first', () => {
  const body = text()
  const scores = [...body.matchAll(/Score (\d+)/g)].map(([, n]) => Number(n))
  expect(scores.length).toBeGreaterThan(5)
  expect(scores).toEqual(scores.toSorted((a, b) => b - a))
  expect(body).toContain('Filter: Optolong L-eXtreme')
  expect(body).toContain('Filter: Optolong L-Pro')
  expect(body).not.toContain('Dark filter')
})

test('says when the moon cuts a window short', () => {
  expect(text({ date: '2027-01-25' })).toContain('ends: moon')
})

const pack = /** @type {import('../core/pack.js').Pack} */ (
  toPack({
    ...examplePack,
    // The made-up pictures, given to two real targets.
    targets: {
      m76: { previews: { [`${rig.id}:l-extreme`]: 'images/neb-hoo.webp' } },
      m1: { previews: { [`${rig.id}:l-extreme`]: 'images/south-broad.webp' }, fallback: 'Made-up reason.' },
    },
  })
)

test('shows an empty frame for each target without a pack', () => {
  const body = text()
  expect(body).toContain('No preview')
  expect(body).not.toContain('Survey data')
  expect(body).not.toContain('Picture credits')
})

test('labels saved pictures as survey data, says why one is broadband, and credits them', () => {
  const sizes = new Map([
    ['images/neb-hoo.webp', 3000],
    ['images/south-broad.webp', 4000],
  ])
  const body = text({ pack, sizes })
  expect(body).toContain('Survey data · Made-up narrowband survey · CC BY-NC-SA 4.0')
  expect(body).toContain('Survey data, broadband image · Made-up broadband survey · ODbL 1.0 Made-up reason.')
  expect(body).toContain('Picture credits')
  expect(body).toContain('Maps by nobody.')
  expect(body).toContain('Pictures by nobody.')
})

test('says when the saved pack has no picture for a target', () => {
  expect(text({ pack })).toContain('No preview')
})

test('labels and credits a picture that isn’t saved, since it is shown from the network', () => {
  const body = text({ pack })
  expect(body).toContain('Survey data · Made-up narrowband survey · CC BY-NC-SA 4.0')
  expect(body).toContain('Maps by nobody.')
})

test('says there is no connection where there is no pack to go by', () => {
  expect(text({ server: 'unreachable' })).toContain('No connection, and this picture isn’t saved on this device.')
})

test('narrows the list and says how many are left', () => {
  const body = text({ chosen: { ...NO_FILTERS, type: 'planetary' } })
  expect(body).toContain('Little Dumbbell Nebula')
  expect(body).not.toContain('Emission nebula Filter:')
  expect(body).toMatch(/\d+ of \d+ targets/)
})

test('names the filters that match nothing and offers to clear them', () => {
  const body = text({ chosen: { name: '', filterId: 'l-pro', minHours: 6, type: 'planetary' } })
  expect(body).toContain('No target matches these filters: Optolong L-Pro, 6 hours or more, Planetary nebula.')
  expect(body).toContain('Clear filters')
})

const search = (/** @type {string} */ name) => text({ chosen: { ...NO_FILTERS, name } })

test('finds a target by any of its names', () => {
  const body = search('m 76')
  expect(body).toContain('Little Dumbbell Nebula')
  expect(body).toMatch(/1 of \d+ targets/)
  expect(body).not.toContain('Not clear')
})

test('says when the target searched for isn’t clear that night, and links to it', () => {
  // M8 is near the sun in January.
  const chosen = { ...NO_FILTERS, name: 'lagoon' }
  const props = { site: huntsville, trees: [{ az: 0, alt: 0 }], rig, filters: FILTERS, date: '2027-01-08', chosen }
  const { body } = render(TargetList, { props })
  expect(body).toContain('No target clear that night has “lagoon” in its name.')
  expect(body).toContain('Not clear for 90 minutes in one stretch that night:')
  expect(body).toContain('href="#targets/m8"')
  expect(body).toContain('Clear search')
})

test('names only the first few that aren’t clear', () => {
  expect(search('ngc')).toMatch(/, and \d+ more/)
})

test('says when no target at all has the name', () => {
  const body = search('zzz')
  expect(body).toContain('No target clear that night has “zzz” in its name.')
  expect(body).not.toContain('Not clear for')
})

test('says so above the cards, where it is seen without scrolling', () => {
  const body = search('m8')
  expect(body).toContain('Bode’s Galaxy')
  expect(body.indexOf('Not clear')).toBeLessThan(body.indexOf('Bode’s Galaxy'))
})
