import { describe, expect, test } from 'vitest'
import { TARGETS } from '../data/targets.js'
import { AGENT_TOOLS, applied, isInForce, standing, taken } from './agentTools.js'
import { exampleGear, withChoice, withFilter, withRig } from './settings.js'
import { nightOf } from './sky.js'
import { suggestRig, suggestionLine } from './suggest.js'
import { clockTime } from './tonight.js'
import { planForRigs, planRows } from './tonightPlan.js'

/** @typedef {import('./agentTools.js').AgentState} AgentState */

/** Made up, with numbers unlike any other in the app, so that a leak can be found. */
const site = { name: 'Quillfeather Paddock', lat: 41.73219, lon: -88.41657, elevM: 237.6, tz: 'America/Chicago' }
const trees = [
  { az: 13.371, alt: 21.843 },
  { az: 97.529, alt: 33.617 },
  { az: 181.267, alt: 17.459 },
  { az: 278.913, alt: 38.771 },
]
const mask = { id: 'mask-1', name: 'Quillfeather Paddock', points: trees }
const date = '2027-01-08'
const now = new Date('2027-01-08T22:00:00Z')

/** @returns {AgentState} */
const full = () => ({
  settings: { ...exampleGear(), site, horizons: [mask], horizonId: 'mask-1' },
  choices: [],
  now,
  targets: TARGETS,
  progress: {},
  changesFor: () => [],
})
/** @returns {AgentState} */
const empty = () => ({ ...full(), settings: { rigs: [], filters: [], site: null, horizons: [], horizonId: null } })

const call = (/** @type {string} */ name, /** @type {unknown} */ input, state = full()) => {
  const tool = AGENT_TOOLS.find((each) => each.name === name)
  if (!tool) throw new Error(`No tool ${name}`)
  return tool.run(input, state)
}
/** @returns {any} */
const result = (/** @type {string} */ name, /** @type {unknown} */ input, state = full()) => call(name, input, state).result

/** What a tool changes, already made. */
const after = (/** @type {string} */ name, /** @type {unknown} */ input, state = full()) => {
  const { result, change } = call(name, input, state)
  if (!change) throw new Error(`No change: ${JSON.stringify(result)}`)
  return { result: /** @type {any} */ (result), change, state: applied(change, state) }
}

const scope = { name: '80 mm f/6', focalMm: 480, apertureMm: 80, camera: 'ASI533MC Pro', wPx: 3008, hPx: 3008, pixelUm: 3.76 }
const chicago = { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' }

describe('what every tool says of itself', () => {
  test('names and descriptions are ones Chrome recommends and the draft allows', () => {
    for (const { name, description, inputSchema, outputSchema } of AGENT_TOOLS) {
      expect(name).toMatch(/^[a-z_]{1,30}$/)
      expect(description.length, name).toBeLessThanOrEqual(500)
      expect(inputSchema.type).toBe('object')
      expect(outputSchema.type).toBe('object')
    }
    expect(new Set(AGENT_TOOLS.map(({ name }) => name)).size).toBe(7)
  })
  test('all but the guide say to read the guide first', () => {
    for (const { name, description } of AGENT_TOOLS) {
      if (name !== 'get_planning_guide') expect(description, name).toContain('Call get_planning_guide first.')
    }
  })
  test('those that change nothing say so, and those that repeat what was typed or imported are untrusted', () => {
    const marks = Object.fromEntries(AGENT_TOOLS.map(({ name, effect, trust }) => [name, `${effect} ${trust}`]))
    expect(marks).toEqual({
      get_planning_guide: 'none trusted',
      get_setup: 'none untrusted',
      set_site: 'modifies trusted',
      save_scope: 'modifies trusted',
      save_filter: 'modifies trusted',
      get_night_plan: 'none untrusted',
      set_night: 'modifies trusted',
    })
    for (const { name, effect } of AGENT_TOOLS) {
      if (effect === 'none') expect(call(name, {}).change, name).toBeUndefined()
    }
  })
  test('none deletes, sends a tree line or turns on the forecast', () => {
    const all = JSON.stringify(AGENT_TOOLS.map(({ name, inputSchema }) => [name, inputSchema]))
    expect(all).not.toMatch(/delete|remove|horizon|tree|cloudForecast/i)
  })
})

describe('what no tool says (D-49)', () => {
  const secrets = [
    site.name,
    ...[site.lat, site.lon, site.elevM].flatMap((n) => [String(n), n.toFixed(1), n.toFixed(2), n.toFixed(3)]),
    ...trees.flatMap(({ az, alt }) => [String(az), String(alt), az.toFixed(1), alt.toFixed(1)]),
  ].map((secret) => secret.replace(/^-/, ''))
  const holdsNone = (/** @type {unknown} */ answer, /** @type {string} */ what) => {
    const text = JSON.stringify(answer)
    for (const secret of secrets) expect(text, `${what} gives ${secret}`).not.toContain(secret)
  }
  const awkward = [
    undefined,
    null,
    [],
    'text',
    7,
    {},
    { nonsense: 1 },
    { date: 'never' },
    { date },
    { date: '2027-06-21' },
    { date, seeing: 'poor', scopeId: 'f4' },
    { date, scopeId: 'nope' },
    { id: 'f4' },
    { id: 'nope', ...scope },
    { id: 'f4', focalMm: {} },
    scope,
    { name: 'Ha', passes: ['ha'] },
    { name: 'Ha', passes: 'ha' },
    { ...chicago, lat: 91 },
    { ...chicago, lat: null, lon: [], tz: {} },
    { ...chicago, tz: 'Mars/Base' },
    chicago,
  ]
  test('not a position, a site’s name, an elevation or a tree line point, whatever is asked', () => {
    // Somewhere that never gets dark in June, so the screen's own words for it would name the site.
    const north = { ...full(), settings: { ...full().settings, site: { ...site, lat: 61.73219 } } }
    const noTrees = { ...full(), settings: { ...full().settings, horizons: [], horizonId: null } }
    const chosen = { ...full(), choices: withChoice([], date, { rigId: 'f4' }) }
    for (const state of [full(), north, noTrees, chosen]) {
      for (const { name, run } of AGENT_TOOLS) {
        for (const input of awkward) {
          const { result } = run(input, state)
          holdsNone(result, `${name}(${JSON.stringify(input)})`)
        }
      }
    }
  }, 60_000)
  test('nor does what is told to the person name the site', () => {
    expect(after('set_site', site).change.text).toBe('An agent changed the site')
    expect(after('set_site', site, empty()).change.text).toBe('An agent saved a site')
  })
  test('setting the same site again reads like any other, so a guess can’t be confirmed', () => {
    expect(result('set_site', { ...chicago })).toEqual(result('set_site', { ...site }))
  })
  test('times come to the minute and scores whole, since a finer one says more of where the site is', () => {
    const plan = result('get_night_plan', { date })
    for (const each of plan.scopes) {
      for (const target of each.targets) {
        expect(Number.isInteger(target.score)).toBe(true)
        for (const turn of target.turns) {
          expect(Object.keys(turn).sort()).toEqual(['end', 'minutes', 'start'])
          expect(turn.start).toMatch(/^\d{1,2}:\d\d [AP]M$/)
          expect(Number.isInteger(turn.minutes)).toBe(true)
        }
      }
    }
    expect(Number.isInteger(plan.dark.minutes)).toBe(true)
  })
  test('the time zone isn’t given either', () => {
    expect(JSON.stringify(result('get_setup', {}))).not.toContain('America')
    expect(JSON.stringify(result('get_night_plan', { date }))).not.toContain('America')
  })
})

describe('get_setup', () => {
  test('with nothing set up, says everything that is missing', () => {
    const setup = result('get_setup', {}, empty())
    expect(setup).toMatchObject({ ok: true, siteSaved: false, treeLineSaved: false, scopes: [], filters: [], tonight: null })
    expect(setup.missing).toHaveLength(4)
    expect(setup.missing.join(' ')).toContain('import or trace one on the Horizon screen')
  })
  test('with everything, gives the gear with its ids, and tonight’s date at the site', () => {
    const setup = result('get_setup', {})
    expect(setup).toMatchObject({ siteSaved: true, treeLineSaved: true, tonight: date, missing: [] })
    expect(setup.scopes.map((/** @type {any} */ { id }) => id)).toEqual(['f10', 'f4'])
    expect(setup.scopes[0]).toEqual({
      id: 'f10',
      name: expect.any(String),
      focalMm: expect.any(Number),
      apertureMm: expect.any(Number),
      camera: expect.any(String),
      wPx: 6248,
      hPx: 4176,
      pixelUm: 3.76,
      minAltDeg: 30,
      refocusEveryC: expect.any(Number),
      refocusMin: expect.any(Number),
    })
    expect(setup.filters[0]).toEqual({ id: expect.any(String), name: expect.any(String), passes: expect.any(Array) })
  })
})

describe('set_site', () => {
  test('saves a whole site, and says only that', () => {
    const { result, state } = after('set_site', chicago, empty())
    expect(state.settings.site).toEqual(chicago)
    expect(result).toEqual({ ok: true, message: 'The site is saved.' })
  })
  test('refuses a latitude of 91 and an unknown time zone as the form does, and changes nothing', () => {
    const { result, change } = call('set_site', { ...chicago, lat: 91, tz: 'Mars/Base' })
    expect(change).toBeUndefined()
    expect(result).toEqual({
      ok: false,
      error: 'Nothing was changed. Correct these fields.',
      problems: {
        lat: 'The latitude must be from -90 to 90.',
        tz: 'Unknown time zone. Use a name such as America/Chicago.',
      },
    })
  })
  test('fills nothing in from the site saved before', () => {
    const { lat: _, ...rest } = chicago
    expect(result('set_site', rest).problems).toEqual({ lat: 'Enter the latitude.' })
  })
})

describe('save_scope', () => {
  test('with no id adds one, and gives its id', () => {
    const { result, state, change } = after('save_scope', scope, empty())
    expect(state.settings.rigs).toEqual([
      {
        id: result.scopeId,
        name: '80 mm f/6',
        focalMm: 480,
        apertureMm: 80,
        sensor: { name: 'ASI533MC Pro', wPx: 3008, hPx: 3008, pixelUm: 3.76 },
        minAltDeg: 30,
        refocusEveryC: 2,
        refocusMin: 3,
      },
    ])
    expect(change.text).toBe('An agent added the scope 80 mm f/6')
  })
  test('with an id changes only the fields given, and keeps the id and the order', () => {
    const { result, state, change } = after('save_scope', { id: 'f10', minAltDeg: 40 })
    const [before] = full().settings.rigs
    expect(state.settings.rigs[0]).toEqual({ ...before, minAltDeg: 40 })
    expect(state.settings.rigs).toHaveLength(2)
    expect(result.scopeId).toBe('f10')
    expect(change.text).toBe(`An agent changed the scope ${before?.name}`)
  })
  test('with an unknown id fails and changes nothing', () => {
    const { result, change } = call('save_scope', { id: 'gone', ...scope })
    expect(change).toBeUndefined()
    expect(result).toEqual({ ok: false, error: expect.stringContaining('No scope has that id.') })
  })
  test('refuses part of a pixel, and an altitude below the floor (D-13)', () => {
    expect(result('save_scope', { ...scope, wPx: 3000.5 }).problems).toEqual({
      wPx: 'The width in pixels must be a whole number.',
    })
    expect(result('save_scope', { ...scope, minAltDeg: 20 }).problems).toHaveProperty('minAltDeg')
  })
  test('refuses a field it doesn’t know, rather than leave it out unsaid', () => {
    const { result, change } = call('save_scope', { id: 'f10', focal_length: 900 })
    expect(change).toBeUndefined()
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining('focalMm') })
  })
})

describe('save_filter', () => {
  test('adds one at the end of the wheel, and changes one in its slot', () => {
    const added = after('save_filter', { name: 'Narrow Ha', passes: ['ha'] })
    expect(added.state.settings.filters.at(-1)).toEqual({ id: added.result.filterId, name: 'Narrow Ha', passes: ['ha'] })
    const [first] = full().settings.filters
    const changed = after('save_filter', { id: first?.id, name: 'Renamed' })
    expect(changed.state.settings.filters[0]).toMatchObject({ id: first?.id, name: 'Renamed', passes: first?.passes })
  })
  test('refuses broadband together with Ha, light it doesn’t know, and an unknown id', () => {
    expect(result('save_filter', { name: 'Both', passes: ['broadband', 'ha'] }).problems).toEqual({
      passes: 'Choose all colors or single lines, not both.',
    })
    expect(result('save_filter', { name: 'Odd', passes: ['uv'] }).problems).toHaveProperty('passes')
    expect(result('save_filter', { name: 'Odd', passes: 'ha' }).problems).toHaveProperty('passes')
    expect(result('save_filter', { id: 'gone', name: 'Odd' }).ok).toBe(false)
  })
  test('one that passes nothing has to be meant', () => {
    expect(result('save_filter', { name: 'Dark' }).problems).toHaveProperty('passes')
    expect(result('save_filter', { name: 'Dark', passes: [] }).ok).toBe(true)
  })
})

describe('set_night', () => {
  test('sets the seeing, the scope, or both, and leaves the rest of the night alone', () => {
    const state = { ...full(), choices: withChoice([], date, { rigId: 'f4', dropC: 6 }) }
    const seen = after('set_night', { date, seeing: 'poor' }, state)
    expect(seen.state.choices).toEqual([{ date, rigId: 'f4', seeing: 'poor', dropC: 6 }])
    expect(seen.change.text).toBe('An agent marked the seeing on Jan 8, 2027 as poor')
    const both = after('set_night', { date, seeing: 'steady', scopeId: 'f10' }, state)
    expect(both.state.choices).toEqual([{ date, rigId: 'f10', seeing: 'steady', dropC: 6 }])
    expect(both.change.text).toMatch(/^An agent marked the seeing on Jan 8, 2027 as steady and chose .+ for it$/)
  })
  test.each([
    [{ date, seeing: 'superb' }, 'steady, average or poor'],
    [{ date: '2027-02-30', seeing: 'poor' }, 'YYYY-MM-DD'],
    [{ seeing: 'poor' }, 'YYYY-MM-DD'],
    [{ date, scopeId: 'gone' }, 'No scope has that id.'],
    [{ date }, 'seeing, scopeId or both'],
  ])('refuses %j', (input, why) => {
    const { result, change } = call('set_night', input)
    expect(change).toBeUndefined()
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining(why) })
  })
})

describe('get_night_plan', () => {
  /** What Tonight works out for the same night. */
  const onTonight = (state = full()) => {
    const night = /** @type {import('./sky.js').Night} */ (nightOf(date, site))
    const rigs = state.settings.rigs.map((rig) => ({ ...rig, filters: state.settings.filters.map(({ id }) => id) }))
    return { night, plans: planForRigs(TARGETS, rigs, { site, trees, filters: state.settings.filters, night }) }
  }
  test('gives each scope’s targets in order, as the plan on Tonight has them', () => {
    const { night, plans } = onTonight()
    const told = result('get_night_plan', { date })
    expect(told.dark).toMatchObject({ start: clockTime(night.start, site.tz), end: clockTime(night.end, site.tz) })
    expect(told.scopes.map((/** @type {any} */ { scopeId }) => scopeId)).toEqual(['f10', 'f4'])
    plans.forEach((plan, i) => {
      const rows = planRows(plan)
      expect(rows.length).toBeGreaterThan(0)
      expect(told.scopes[i].targets.map((/** @type {any} */ { name }) => name)).toEqual(rows.map(({ target }) => target.names[0]))
      expect(told.scopes[i].targets[0]).toMatchObject({
        filter: rows[0]?.filter.name,
        score: Math.round(rows[0]?.score.total ?? 0),
        turns: rows[0]?.blocks.map(({ start, end }) => ({ start: clockTime(start, site.tz), end: clockTime(end, site.tz) })),
      })
    })
  })
  test('gives the app’s own suggestion and reason, for the seeing set', () => {
    const { plans } = onTonight()
    for (const seeing of /** @type {const} */ (['steady', 'average', 'poor'])) {
      const state = { ...full(), choices: withChoice([], date, { seeing }) }
      const own = suggestRig(plans, seeing)
      const told = result('get_night_plan', { date }, state)
      expect(told.seeing).toBe(seeing)
      expect(told.suggested).toEqual({ scopeId: own?.rigId, reason: own && suggestionLine(own, plans, null) })
    }
  })
  test('poor seeing takes the suggestion from a fine-scale scope it had in steady seeing', () => {
    // The same frame on each. The coarse one plans a little less of the sky, so it is second until the seeing counts.
    const [fine] = exampleGear().rigs
    if (!fine) throw new Error('No example scope')
    const coarse = { ...fine, id: 'coarse', name: 'Coarse', minAltDeg: 65, sensor: { ...fine.sensor, wPx: 1562, hPx: 1044, pixelUm: 15.04 } }
    const state = full()
    state.settings.rigs = [fine, coarse]
    const best = (/** @type {import('./suggest.js').Seeing} */ seeing) =>
      result('get_night_plan', { date }, { ...state, choices: withChoice([], date, { seeing }) }).suggested.scopeId
    expect(best('steady')).toBe(suggestRig(onTonight(state).plans, 'steady')?.rigId)
    expect(best('steady')).toBe(fine.id)
    expect(best('poor')).toBe('coarse')
  })
  test('plans tonight when no date is given', () => {
    expect(result('get_night_plan', {})).toEqual(result('get_night_plan', { date }))
  })
  test('after Replan from now, gives the chosen scope’s plan from then on, as Tonight does', () => {
    const replanned = new Date('2027-01-09T06:00:00Z')
    const state = {
      ...full(),
      choices: withChoice([], date, { rigId: 'f4' }),
      changesFor: (/** @type {string} */ _, /** @type {string} */ rigId) => (rigId === 'f4' ? [{ replanned, current: null }] : []),
    }
    const [other, chosen] = result('get_night_plan', { date }, state).scopes
    expect(chosen).toMatchObject({ chosen: true, replannedAt: '12:00 AM' })
    expect(chosen.targets[0].turns[0].start).toMatch(/AM$/)
    expect(other).toEqual(result('get_night_plan', { date }).scopes[0])
  })
  test.each([
    ['site', { site: null }],
    ['tree line', { horizons: [], horizonId: null }],
    ['scope', { rigs: [] }],
    ['filter', { filters: [] }],
  ])('with no %s, says so', (what, without) => {
    const state = { ...full(), settings: { ...full().settings, ...without } }
    const told = result('get_night_plan', { date }, state)
    expect(told).toMatchObject({ ok: false, error: expect.stringContaining('get_setup') })
    expect(told.missing).toEqual([expect.stringMatching(new RegExp(what, 'i'))])
  })
  test('a night that never gets dark has no plan, and says why', () => {
    const north = { ...full(), settings: { ...full().settings, site: { ...site, lat: 61 } } }
    expect(result('get_night_plan', { date: '2027-06-21' }, north)).toMatchObject({
      ok: true,
      dark: null,
      suggested: null,
      scopes: [],
      note: 'It never gets fully dark at the site on that date, so there is nothing to plan.',
    })
  })
  test('with trees all the way up, each scope has nothing, and says why', () => {
    const state = full()
    state.settings.horizons = [{ ...mask, points: [{ az: 0, alt: 89 }] }]
    const told = result('get_night_plan', { date }, state)
    expect(told).toMatchObject({ ok: true, suggested: null })
    for (const each of told.scopes) {
      expect(each.targets).toEqual([])
      expect(each.note).toContain('No target can be shot for 90 minutes in one stretch')
    }
  })
  test('a target the plan comes back to is listed once, with both turns', () => {
    // A wall in the south splits the night of whatever crosses it.
    const state = full()
    const wall = [{ az: 0, alt: 0 }, { az: 119, alt: 0 }, { az: 120, alt: 85 }, { az: 240, alt: 85 }, { az: 241, alt: 0 }]
    state.settings.horizons = [{ ...mask, points: wall }]
    const found = TARGETS.map((target) => result('get_night_plan', { date }, { ...state, targets: [target] })).find((told) =>
      told.scopes.some((/** @type {any} */ each) => each.targets.some((/** @type {any} */ { turns }) => turns.length > 1)),
    )
    expect(found).toBeDefined()
    expect(found.scopes.every((/** @type {any} */ { targets }) => targets.length <= 1)).toBe(true)
  }, 60_000)
  test('on a night when the clocks change, says so, and the minutes are the real ones', () => {
    const told = result('get_night_plan', { date: '2026-10-31' })
    expect(told.note).toContain('The clocks change during this night')
    // 6:18 PM or so to 4:50 AM or so, and an hour more than the clock shows.
    const at = (/** @type {string} */ text) => Date.parse(`2026-01-01T${/** @type {any} */ (new Date(`2026-01-01 ${text}`)).toTimeString().slice(0, 8)}Z`) / 60_000
    expect(told.dark.minutes).toBe(at(told.dark.end) + 24 * 60 - at(told.dark.start) + 60)
    expect(result('get_night_plan', { date }).note).toBeUndefined()
  })
  test('refuses a date that doesn’t exist', () => {
    expect(result('get_night_plan', { date: '2027-02-30' })).toMatchObject({ ok: false, error: expect.stringContaining('YYYY-MM-DD') })
  })
})

describe('taking a change back', () => {
  test('restores only what it touched', () => {
    const start = full()
    const { change, state } = after('save_scope', { id: 'f10', minAltDeg: 40 }, start)
    const later = { ...state, settings: { ...withFilter(state.settings, { name: 'Mine', passes: ['ha'] }, null), subSec: 120 } }
    expect(isInForce(change, later)).toBe(true)
    const undone = taken(change, later)
    expect(undone.settings.rigs).toEqual(start.settings.rigs)
    expect(undone.settings.filters).toEqual(later.settings.filters)
    expect(undone.settings.subSec).toBe(120)
  })
  test('an added scope goes, even the only one, and a first site too', () => {
    const added = after('save_scope', scope, empty())
    expect(taken(added.change, added.state).settings.rigs).toEqual([])
    const placed = after('set_site', chicago, empty())
    expect(taken(placed.change, placed.state).settings.site).toBeNull()
  })
  test('a night keeps what the change left alone', () => {
    const { change, state } = after('set_night', { date, seeing: 'poor' })
    const later = { ...state, choices: withChoice(state.choices, date, { rigId: 'f4' }) }
    expect(taken(change, later).choices).toEqual([{ date, rigId: 'f4', seeing: 'average' }])
  })
  test('can’t be done once the same thing is changed again, or removed', () => {
    const { change, state, result } = after('save_scope', scope)
    const saved = state.settings.rigs.at(-1)
    if (!saved) throw new Error('Nothing saved')
    const edited = { ...state, settings: withRig(state.settings, { ...saved, name: 'Mine' }, result.scopeId) }
    expect(standing([change], state)).toEqual([change])
    expect(standing([change], edited)).toEqual([])
    expect(standing([change], full())).toEqual([])
  })
  test('of two to the same thing, the earlier can be taken back after the later, back to the person’s own', () => {
    const one = after('set_site', chicago)
    const two = after('set_site', { ...chicago, name: 'Again', lat: 42 }, one.state)
    const both = [one.change, two.change]
    expect(standing(both, two.state)).toEqual(both)
    expect(taken(one.change, taken(two.change, two.state)).settings.site).toEqual(site)
    // The person's own later edit ends both.
    const moved = { ...two.state, settings: { ...two.state.settings, site: { ...chicago, lat: 10 } } }
    expect(standing(both, moved)).toEqual([])
  })
})
