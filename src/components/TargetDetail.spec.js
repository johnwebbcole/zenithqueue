import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import { FILTERS, RIGS } from '../data/gear.js'
import TargetDetail from './TargetDetail.svelte'
import TargetList from './TargetList.svelte'

const huntsville = { name: 'Huntsville', lat: 34.7304, lon: -86.5861, elevM: 190, tz: 'America/Chicago' }
const rig = /** @type {import('../core/gear.js').Rig} */ (RIGS[0])
const made = { kind: /** @type {const} */ ('broadband'), source: 'made', credit: 'Made up.', license: 'MIT' }
/** @type {import('../core/pack.js').Pack} */
const pack = {
  version: 1,
  sources: { made: { name: 'Made-up pictures' } },
  images: { 'images/a.webp': { ...made, width: 300, height: 200 } },
  targets: { m76: { previews: { 'f10:l-extreme': 'images/a.webp' }, fallback: 'Why it is broadband.' } },
}

const html = (/** @type {Partial<{ id: string, alt: number, date: string }>} */ options = {}) => {
  const { id = 'm76', alt = 0, date = '2027-01-08' } = options
  return render(TargetDetail, { props: { id, site: huntsville, trees: [{ az: 0, alt }], rig, filters: FILTERS, date } }).body
}
const text = (/** @type {Parameters<typeof html>[0]} */ options = {}) =>
  html(options).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')

const times = /\d{1,2}:\d\d [AP]M to \d{1,2}:\d\d [AP]M/g

// M81 is a galaxy, so on January 25 moonrise ends its night.
test.each([
  ['m76', '2027-01-08'],
  ['m81', '2027-01-25'],
])('names each thing drawn and gives the same times as the list: %s on %s', (id, date) => {
  const list = render(TargetList, { props: { site: huntsville, trees: [{ az: 0, alt: 0 }], rig, filters: FILTERS, date } })
  const row = list.body.split(`href="#targets/${id}"`)[1]?.split('</h2>')[1]?.split('href="#targets/')[0] ?? ''
  const listed = row.replace(/<[^>]*>/g, '').match(times)
  expect(listed).toBeTruthy()

  const body = text({ id, date })
  expect(body.match(times)).toEqual(listed)
  for (const label of ['Clear to shoot', 'Trees in its direction', '2° margin above the trees', 'Lowest altitude, 30°']) {
    expect(body).toContain(label)
  }
  // Each time is also written on the chart.
  for (const time of listed?.[0]?.split(' to ') ?? []) expect(body.split(time).length).toBeGreaterThan(2)
})

test('still draws the curve of a target that never clears', () => {
  expect(html({ alt: 89 })).toMatch(/<polyline[^>]*class="mark-target/)
  expect(text({ alt: 89 })).toContain('It is never clear on that night')
})

test('says so for an unknown id, and links back', () => {
  expect(text({ id: 'nothing' })).toContain('There is no target called “nothing”')
  expect(html({ id: 'nothing' })).toContain('href="#targets"')
})

test('links back to the screen it was opened from, and names it', () => {
  const props = { id: 'm76', site: huntsville, trees: [{ az: 0, alt: 0 }], rig, filters: FILTERS, date: '2027-01-08' }
  const { body } = render(TargetDetail, { props: { ...props, back: { href: '#tonight?date=2027-01-08', label: 'Tonight' } } })
  expect(body).toContain('href="#tonight?date=2027-01-08"')
  expect(body.replace(/<!--.*?-->/g, '')).toContain('Back to Tonight')
})

test('asks for a date when there is none', () => {
  expect(text({ date: '' })).toContain('Choose a date')
})

test('names the filter, and says how much time the moon spoils for it', () => {
  expect(text({ id: 'm81', date: '2027-01-25' })).toMatch(/Filter: Optolong L-Pro .*The moon takes \d+ minutes/)
  expect(text({ id: 'm76' })).toContain('Filter: Optolong L-eXtreme')
  expect(text({ id: 'm76' })).not.toContain('The moon takes')
})

test('blames the moon, not the trees, when it takes the whole night', () => {
  // The night of the full moon.
  const body = text({ id: 'm81', date: '2027-01-22' })
  expect(body).toMatch(/The moon takes \d+ minutes/)
  expect(body).not.toContain('never clear')
})

/** The page with the preview pack saved. */
const saved = (/** @type {Record<string, unknown>} */ more = {}) => {
  const props = { id: 'm76', site: huntsville, trees: [{ az: 0, alt: 0 }], rig, filters: FILTERS, date: '2027-01-08', pack }
  return render(TargetDetail, { props: { ...props, sizes: new Map([['images/a.webp', 1]]), ...more } })
    .body.replace(/<!--.*?-->/g, '')
}

test('frames it through the filter that suits it, with the gallery’s labels and credits', () => {
  const body = saved()
  expect(body).toContain('Optolong L-eXtreme (suits it best)')
  expect(body).not.toContain('Dark filter')
  expect(body).toContain('Survey data, broadband image · Made-up pictures · MIT')
  expect(body).toContain('Why it is broadband.')
  expect(body).toContain('Picture credits')
})

test('labels and credits a picture that isn’t saved', () => {
  const body = saved({ sizes: new Map() })
  expect(body).toContain('Survey data, broadband image · Made-up pictures · MIT')
  expect(body).toContain('Picture credits')
})

test('says when the pack has no picture, or there is no connection to get one', () => {
  expect(saved({ id: 'm81' })).toContain('No preview')
  const offline = saved({ pack: null, sizes: new Map(), server: 'unreachable' })
  expect(offline).toContain('No connection, and this picture isn’t saved on this device.')
})

test('starts at the angle saved, and can forget it', () => {
  expect(saved({ chosen: 40 })).toMatch(/aria-label="Frame at 40°"/)
  expect(saved({ chosen: 40 })).toContain('Forget it')
  expect(saved()).not.toContain('Forget it')
})

test('links to an AstroBin search for the name and the filter', () => {
  expect(saved()).toContain('href="https://www.astrobin.com/search/?q=Little%20Dumbbell%20Nebula%20L-eXtreme"')
})

test('shows the year’s months, even where the night itself can’t be drawn', () => {
  expect(text()).toMatch(/Best months .*January: [\d.]+ hours clear/)
  const london = { ...huntsville, lat: 51.5, lon: -0.1, tz: 'Europe/London' }
  const body = saved({ site: london, date: '2027-06-15' })
  expect(body).toContain('never fully dark')
  expect(body).toContain('Framing')
})

/** The Shoot this section of a page, as text. */
const shoot = (/** @type {Record<string, unknown>} */ more = {}) =>
  (saved(more).split('Shoot this</h2>')[1]?.split('</section>')[0] ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')

test('has what to set at the scope, as the chart gives it, and the text to copy', () => {
  const body = shoot({ chosen: 40, progress: { hours: 4, goalHours: 20 }, subSec: 120, dropC: 4 })
  const [start, end] = text().match(times)?.[0]?.split(' to ') ?? []
  expect(body).toContain(`Start ${start}`)
  expect(body).toContain(`Stop ${end}, `)
  expect(body).toMatch(/Filter Optolong L-eXtreme .*Exposure 120 s × \d+ frames/)
  expect(body).toContain('Camera angle 40°, as you set it')
  expect(body).toMatch(/RA 01h 42m \d\ds \(J2000\) Dec \+51° 34′ \d\d″ \(J2000\)/)
  expect(body).toContain('Goal 16 h to go')
  for (const button of ['Copy for the ASIAIR', 'Copy shot list', 'Copy coordinates']) expect(body).toContain(button)
  expect(body).not.toContain('Huntsville')
})

test('points to Framing only when there is no angle to give', () => {
  expect(shoot()).toContain('Set it in Framing')
  expect(shoot({ chosen: 40 })).not.toContain('Set it in Framing')
})

test('keeps the coordinates, and points to Best months, when there is nothing to shoot', () => {
  const short = shoot({ trees: [{ az: 0, alt: 89 }] })
  expect(short).toContain('It isn’t clear for 90 minutes in one stretch that night')
  expect(short).toContain('See its best months')
  expect(short).toContain('Copy coordinates')
  expect(short).not.toContain('Copy for the ASIAIR')
  const london = { ...huntsville, lat: 51.5, lon: -0.1, tz: 'Europe/London' }
  expect(shoot({ site: london, date: '2027-06-15' })).toContain('It never gets fully dark that night')
})

test('offers the wheel when no filter in it suits', () => {
  const narrow = FILTERS.filter(({ id }) => id !== 'l-pro')
  const body = shoot({ id: 'm81', filters: narrow })
  expect(body).toContain('No filter in the wheel suits it')
  expect(body).toContain('Choose a filter')
  expect(body).toContain('Optolong L-eXtreme')
})

test('blames the moon when it leaves too little, since Best months leaves it out', () => {
  const hint = 'try another filter below, or a night when the moon is less full'
  expect(shoot({ id: 'm81', date: '2027-01-22' })).toContain(hint)
  expect(shoot({ trees: [{ az: 0, alt: 89 }] })).not.toContain(hint)
})

/** The page of a target for several nights. */
const several = (/** @type {[string, boolean][]} */ nights, /** @type {Record<string, unknown>} */ more = {}) => {
  const evenings = nights.map(([date, ticked]) => ({ date, ticked }))
  const date = evenings[0]?.date ?? ''
  const props = { id: 'm76', site: huntsville, trees: [{ az: 0, alt: 0 }], rig, filters: FILTERS, date, evenings, ...more }
  return render(TargetDetail, { props }).body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
}

test('lists what to set on each ticked night, with the times of its own page and a total to the goal', () => {
  const progress = { hours: 2, goalHours: 40 }
  const body = several([['2027-01-05', true], ['2027-01-06', false], ['2027-01-07', true]], { progress })
  const shoot = body.split('Shoot this')[1]?.split('The target')[0] ?? ''
  expect(shoot).toContain('2 ticked nights')
  expect(shoot).toMatch(/In all \d+ frames, [\d.]+ h of exposure, on 2 of 2 nights/)
  expect(shoot).toMatch(/Goal 38 h to go, [\d.]+ h after this/)
  expect(shoot).not.toContain('Wed, Jan 6')
  for (const [date, name] of [['2027-01-05', 'Tue, Jan 5'], ['2027-01-07', 'Thu, Jan 7']]) {
    const [time] = text({ date }).match(times) ?? []
    expect(shoot).toContain(`${name} ${time}`)
  }
  expect(shoot.match(/Copy for the ASIAIR/g)).toHaveLength(2)
  expect(shoot.match(/Temperature drop/g)).toHaveLength(2)
})

test('each of several nights has its own drop, with where it came from', () => {
  const drops = /** @type {Record<string, import('../core/forecast.js').Drop>} */ ({
    '2027-01-05': { dropC: 8, dropNote: 'From the forecast, fetched just now' },
    '2027-01-07': { dropC: 0, dropNote: 'No forecast' },
  })
  const nights = /** @type {[string, boolean][]} */ ([['2027-01-05', true], ['2027-01-07', true]])
  const frames = (/** @type {string} */ body) => [...body.matchAll(/L-eXtreme, (\d+) frames/g)].map((found) => Number(found[1]))
  const body = several(nights, { dropFor: (/** @type {string} */ date) => drops[date] })
  expect(body).toMatch(/From the forecast, fetched just now.*Thu, Jan 7.*No forecast/)
  const [cooled = 0, steady = 0] = frames(body)
  const [plain = 0, same = 0] = frames(several(nights))
  expect(cooled).toBeLessThan(plain)
  expect(steady).toBe(same)
})

test('says which of the nights give nothing, and why', () => {
  // M81 is a galaxy, and January 22 has a full moon.
  const body = several([['2027-01-08', true], ['2027-01-22', true]], { id: 'm81' })
  expect(body).toMatch(/on 1 of 2 nights/)
  expect(body).toMatch(/Fri, Jan 22 Not clear for 90 minutes in one stretch\. The moon takes \d+ minutes/)
})

test('charts the first night there is something to shoot', () => {
  expect(several([['2027-01-22', true], ['2027-01-08', true]], { id: 'm81' })).toContain('Evening of Jan 8, 2027')
})

test('with no night ticked, or none with anything, says so', () => {
  expect(several([['2027-01-05', false], ['2027-01-06', false]])).toContain('No night is ticked, so there is nothing to shoot.')
  const blocked = several([['2027-01-05', true], ['2027-01-06', true]], { trees: [{ az: 0, alt: 89 }] })
  expect(blocked).toContain('See its best months')
  expect(blocked).not.toContain('Copy shot list')
})

// City-center coordinates, as published. The Tadpoles Nebula's heights come from a separate calculation.
const chicago = { name: 'Chicago', lat: 41.8781, lon: -87.6298, elevM: 180, tz: 'America/Chicago' }
const tadpoles = (/** @type {import('../core/horizon.js').HorizonPoint[]} */ trees) =>
  render(TargetDetail, {
    props: { id: 'ic410', site: chicago, trees, rig, filters: FILTERS, date: '2027-01-08' },
  }).body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')

test('each clear stretch says where it starts and ends', () => {
  expect(tadpoles([])).toContain('From east, 46° up, to west, 30° up')
  // A tall tree due south splits the night in two.
  const tree = [
    { az: 164, alt: 0 },
    { az: 165, alt: 89 },
    { az: 195, alt: 89 },
    { az: 196, alt: 0 },
  ]
  const spans = tadpoles(tree).match(/From \w+, \d+° up, to \w+, \d+° up/g) ?? []
  expect(spans).toHaveLength(2)
  expect(spans[0]).toMatch(/^From east, 46° up, to south/)
  expect(spans[1]).toMatch(/, to west, 30° up$/)
})
