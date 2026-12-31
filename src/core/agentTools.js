/**
 * What an AI agent in the browser can do with the app, and what it is told (D-49). Each tool works
 * from a plain copy of the state to an answer, and perhaps a change for the caller to make. No answer,
 * a refusal included, may hold the site's position, elevation or name, or a point of a tree line.
 */
import { GUIDE } from './agentGuide.js'
import { BANDS, MIN_ALT_DEG, filterFields, rigFields, validateFilter, validateRig } from './gear.js'
import { choiceFor, gearOf, maskInUse, withChoice, withFilter, withRig } from './settings.js'
import { parseSite } from './site.js'
import { SEEING, suggestionLine } from './suggest.js'
import { clockTime, eveningName, isDate, tonightAt } from './tonight.js'
import { NOTHING_FITS, choiceOn, leavesOut, planRows, plansOn } from './tonightPlan.js'

/** @typedef {import('./settings.js').Settings} Settings */
/** @typedef {import('./settings.js').DatedChoice} DatedChoice */
/**
 * @typedef {object} AgentState
 * @property {Settings} settings
 * @property {DatedChoice[]} choices  the scope and seeing of each night lately
 * @property {Date} now
 * @property {import('./target.js').Target[]} targets
 * @property {Record<string, import('./score.js').Progress>} progress  by target id
 * @property {(date: string, rigId: string) => import('./nextUp.js').Change[]} changesFor  those made on Next up
 */
/** @typedef {Pick<AgentState, 'settings' | 'choices'>} Changeable */
/** @typedef {Partial<Pick<import('./settings.js').Choice, 'rigId' | 'seeing'>>} NightPart  only what was set */
/**
 * The one thing a change touched, before and after it. Null is where there was none.
 * @typedef {{ kind: 'site', before: Settings['site'], after: Settings['site'] }
 *   | { kind: 'rigs', id: string, before: Settings['rigs'][number] | null, after: Settings['rigs'][number] | null }
 *   | { kind: 'filters', id: string, before: Settings['filters'][number] | null, after: Settings['filters'][number] | null }
 *   | { kind: 'night', date: string, before: NightPart, after: NightPart }} Edit
 */
/** @typedef {Edit & { text: string }} AgentChange  `text` is what to tell the person */
/** @typedef {{ ok: true } & Record<string, unknown>} Told */
/** @typedef {{ ok: false, error: string, problems?: Record<string, string>, missing?: string[] }} Refused */
/** @typedef {{ result: Told | Refused, change?: AgentChange }} Answer */
/** @typedef {{ type: 'object', properties: Record<string, object>, required?: string[], additionalProperties?: boolean }} Schema */
/**
 * @typedef {object} AgentTool
 * @property {string} name
 * @property {string} title
 * @property {string} description
 * @property {Schema} inputSchema
 * @property {Schema} outputSchema
 * @property {'none' | 'modifies'} effect
 * @property {'trusted' | 'untrusted'} trust  untrusted when the answer repeats text that was typed or imported
 * @property {(input: unknown, state: AgentState) => Answer} run
 */

const FIRST = 'Call get_planning_guide first.'

/** @returns {Answer} */
const refuse = (/** @type {string} */ error, /** @type {Partial<Refused>} */ more = {}) => ({
  result: { ok: false, error, ...more },
})
/** @returns {Answer} */
const wrongFields = (/** @type {Record<string, string>} */ problems) =>
  refuse('Nothing was changed. Correct these fields.', { problems })
const NO_SCOPE = 'No scope has that id. Nothing was changed. get_setup lists the ids.'
const NO_FILTER = 'No filter has that id. Nothing was changed. get_setup lists the ids.'
const BAD_DATE = 'Give the evening’s date as YYYY-MM-DD, such as 2027-01-08.'

/** The forms check text, so a number is turned into it. Anything else counts as left empty. */
const text = (/** @type {unknown} */ value) =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : ''

/**
 * @param {unknown} input
 * @param {Schema} schema
 * @returns {Record<string, unknown> | null} the fields given, or null when it isn't an object or has a
 *   field the tool doesn't take. Null and undefined fields count as not given.
 */
function fieldsOf(input, { properties }) {
  if (input === undefined || input === null) return {}
  if (typeof input !== 'object' || Array.isArray(input)) return null
  if (Object.keys(input).some((key) => !Object.hasOwn(properties, key))) return null
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined && value !== null))
}

/** What was sent isn't repeated, in case it holds something private. */
const onlyThese = (/** @type {Schema} */ { properties }) =>
  refuse(`Nothing was done. Send an object with only these fields: ${Object.keys(properties).join(', ') || 'none'}.`)

/**
 * @param {Omit<AgentTool, 'run'> & { answer: (fields: Record<string, unknown>, state: AgentState) => Answer }} tool
 * @returns {AgentTool}
 */
const toolOf = ({ answer, ...tool }) => ({
  ...tool,
  run(input, state) {
    const fields = fieldsOf(input, tool.inputSchema)
    return fields ? answer(fields, state) : onlyThese(tool.inputSchema)
  },
})

const string = (/** @type {string} */ description) => ({ type: 'string', description })
const number = (/** @type {string} */ description) => ({ type: 'number', description })
const list = { type: 'array', items: { type: 'object' } }

/** @returns {Schema} */
const takes = (/** @type {Record<string, object>} */ properties, /** @type {string[]} */ required = []) => ({
  type: 'object',
  properties,
  ...(required.length && { required }),
  additionalProperties: false,
})
/** Every answer says whether it worked, and why not. @returns {Schema} */
const gives = (/** @type {Record<string, object>} */ properties) => ({
  type: 'object',
  properties: {
    ok: { type: 'boolean' },
    error: string('Why it was refused'),
    problems: { type: 'object', description: 'What is wrong with each field' },
    ...properties,
  },
  required: ['ok'],
})
const saved = gives({ message: { type: 'string' } })

/** @returns {string[]} what a plan still needs, in words for the agent */
function missingFrom(/** @type {Settings} */ settings) {
  const missing = []
  if (!settings.site) missing.push('A site. Ask the person where they observe from, then use set_site.')
  if (!maskInUse(settings)) {
    missing.push('A tree line. Ask the person to import or trace one on the Horizon screen. No tool can add it.')
  }
  if (!settings.rigs.length) missing.push('A scope. Use save_scope.')
  if (!settings.filters.length) missing.push('A filter. Use save_filter.')
  return missing
}

const NO_INPUT = takes({})
const DATE = string('The evening’s date at the site, YYYY-MM-DD')

const guide = toolOf({
  name: 'get_planning_guide',
  title: 'Read the planning guide',
  description:
    'How to set up ZenithQueue, an astrophotography planner, and plan a night with it: the order to use its tools in, where to look up cloud, seeing and transparency, and what they mean for the choice of night and scope. Call this before any other tool.',
  inputSchema: NO_INPUT,
  outputSchema: gives({ guide: { type: 'string' } }),
  effect: 'none',
  trust: 'trusted',
  answer: () => ({ result: { ok: true, guide: GUIDE } }),
})

const getSetup = toolOf({
  name: 'get_setup',
  title: 'See what is set up',
  description: `${FIRST} Says whether a site and a tree line are saved, lists the scopes and filters with their ids, gives tonight’s date at the site, and says what is missing before a night can be planned. It never says where the site is.`,
  inputSchema: NO_INPUT,
  outputSchema: gives({
    siteSaved: { type: 'boolean' },
    treeLineSaved: { type: 'boolean' },
    scopes: list,
    filters: list,
    tonight: { type: ['string', 'null'], description: 'The evening’s date, or null with no site' },
    missing: { type: 'array', items: { type: 'string' } },
  }),
  effect: 'none',
  trust: 'untrusted',
  answer: (_, { settings, now }) => ({
    result: {
      ok: true,
      siteSaved: !!settings.site,
      // Only whether there is one: a mask is often named after the site.
      treeLineSaved: !!maskInUse(settings),
      scopes: settings.rigs.map(
        ({ id, name, focalMm, apertureMm, sensor, minAltDeg, refocusEveryC, refocusMin }) => ({
          id,
          name,
          focalMm,
          apertureMm,
          camera: sensor.name,
          wPx: sensor.wPx,
          hPx: sensor.hPx,
          pixelUm: sensor.pixelUm,
          minAltDeg,
          refocusEveryC,
          refocusMin,
        }),
      ),
      filters: settings.filters.map(({ id, name, passes }) => ({ id, name, passes })),
      tonight: settings.site ? tonightAt(now, settings.site) : null,
      missing: missingFrom(settings),
    },
  }),
})

const setSite = toolOf({
  name: 'set_site',
  title: 'Set the site',
  description: `${FIRST} Saves where the person observes from, in place of any site already saved. Give every field. Use only a position the person gave you or confirmed, and replace a saved site only when they ask.`,
  inputSchema: takes(
    {
      name: string('What the person calls the place'),
      lat: number('Latitude in degrees, -90 to 90. South is negative.'),
      lon: number('Longitude in degrees, -180 to 180. West is negative.'),
      elevM: number('Elevation in meters above sea level, -500 to 9000'),
      tz: string('Time zone name, such as America/Chicago'),
    },
    ['name', 'lat', 'lon', 'elevM', 'tz'],
  ),
  outputSchema: saved,
  effect: 'modifies',
  trust: 'trusted',
  answer({ name, lat, lon, elevM, tz }, { settings }) {
    const { site, errors } = parseSite({ name: text(name), lat: text(lat), lon: text(lon), elevM: text(elevM), tz: text(tz) })
    if (errors) return wrongFields(errors)
    return {
      // The same whatever was saved before, so that a guess at the site can't be confirmed.
      result: { ok: true, message: 'The site is saved.' },
      change: {
        kind: 'site',
        before: settings.site,
        after: site,
        text: settings.site ? 'An agent changed the site' : 'An agent saved a site',
      },
    }
  },
})

const saveScope = toolOf({
  name: 'save_scope',
  title: 'Add or change a scope',
  description: `${FIRST} Adds a scope with its camera, or changes the one whose id is given. To add, give name, focalMm, apertureMm, camera, wPx, hPx and pixelUm. To change, give the id and only the fields to change. Look up the camera’s numbers and confirm them with the person.`,
  inputSchema: takes({
    id: string('The scope to change, from get_setup. Leave it out to add one.'),
    name: string('What the person calls this setup'),
    focalMm: number('Focal length in mm, with any reducer or Barlow already multiplied in'),
    apertureMm: number('Aperture in mm'),
    camera: string('The camera’s name'),
    wPx: number('Sensor width in pixels, the longer side'),
    hPx: number('Sensor height in pixels'),
    pixelUm: number('Pixel size in micrometers'),
    minAltDeg: number(`Lowest altitude to plan, ${MIN_ALT_DEG} to 89 degrees. Starts at ${MIN_ALT_DEG}. Change it only if the person asks.`),
    refocusEveryC: number('The drop in °C that calls for a refocus. Starts at 2.'),
    refocusMin: number('Minutes one refocus takes. Starts at 3.'),
  }),
  outputSchema: gives({ message: { type: 'string' }, scopeId: { type: 'string' } }),
  effect: 'modifies',
  trust: 'trusted',
  answer({ id, ...given }, { settings }) {
    const before = settings.rigs.find((rig) => rig.id === id) ?? null
    if (id !== undefined && !before) return refuse(NO_SCOPE)
    const typed = Object.fromEntries(Object.entries(given).map(([key, value]) => [key, text(value)]))
    const { rig, errors } = validateRig({ ...rigFields(before), ...typed })
    if (errors) return wrongFields(errors)
    const { rigs } = withRig(settings, rig, before?.id ?? null)
    const after = before ? rigs.find((each) => each.id === before.id) : rigs.at(-1)
    if (!after) return refuse(NO_SCOPE)
    return {
      result: { ok: true, scopeId: after.id, message: before ? 'The scope is changed.' : 'The scope is added.' },
      change: { kind: 'rigs', id: after.id, before, after, text: `An agent ${before ? 'changed' : 'added'} the scope ${after.name}` },
    }
  },
})

const saveFilter = toolOf({
  name: 'save_filter',
  title: 'Add or change a filter',
  description: `${FIRST} Adds a filter to the end of the wheel, which every scope uses, or changes the one whose id is given. To add, give its name and the light it passes. To change, give the id and only the fields to change. Look up what a filter passes and confirm it with the person.`,
  inputSchema: takes({
    id: string('The filter to change, from get_setup. Leave it out to add one.'),
    name: string('The filter’s name'),
    passes: {
      type: 'array',
      items: { type: 'string', enum: BANDS },
      description: 'The light it passes: broadband alone, or any of the lines. Empty for a cover that passes none.',
    },
  }),
  outputSchema: gives({ message: { type: 'string' }, filterId: { type: 'string' } }),
  effect: 'modifies',
  trust: 'trusted',
  answer({ id, name, passes }, { settings }) {
    const before = settings.filters.find((filter) => filter.id === id) ?? null
    if (id !== undefined && !before) return refuse(NO_FILTER)
    const fields = filterFields(before)
    if (name !== undefined) fields.name = text(name)
    if (passes !== undefined || !before) {
      if (!Array.isArray(passes)) return wrongFields({ passes: `Give a list of the light it passes, from ${BANDS.join(', ')}.` })
      fields.passes = passes
    }
    const { filter, errors } = validateFilter(fields)
    if (errors) return wrongFields(errors)
    const { filters } = withFilter(settings, filter, before?.id ?? null)
    const after = before ? filters.find((each) => each.id === before.id) : filters.at(-1)
    if (!after) return refuse(NO_FILTER)
    return {
      result: { ok: true, filterId: after.id, message: before ? 'The filter is changed.' : 'The filter is added.' },
      change: { kind: 'filters', id: after.id, before, after, text: `An agent ${before ? 'changed' : 'added'} the filter ${after.name}` },
    }
  },
})

const MINUTE_MS = 60_000
/** Whole minutes between the clock times shown, so it says no more of the site than they do. */
const minutesBetween = (/** @type {Date} */ start, /** @type {Date} */ end) =>
  Math.floor(+end / MINUTE_MS) - Math.floor(+start / MINUTE_MS)

/** @returns {boolean} whether the clock at the site is put forward or back in the night */
function clocksChange(/** @type {import('./sky.js').Night} */ { start, end }, /** @type {string} */ tz) {
  const offset = (/** @type {Date} */ time) =>
    new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' })
      .formatToParts(time)
      .find(({ type }) => type === 'timeZoneName')?.value
  return offset(start) !== offset(end)
}

/** @returns {string} */
const sentence = (/** @type {string} */ words) => `${words.charAt(0).toUpperCase()}${words.slice(1)}.`

const getNightPlan = toolOf({
  name: 'get_night_plan',
  title: 'Read a night’s plan',
  description: `${FIRST} Gives the app’s plan for a night: when it is fully dark, the seeing now set, the scope the app suggests and why, and for each scope its targets in order, each with a filter, a score out of 100, and when to start and stop. Times are the site’s local time, and those after midnight belong to the next day.`,
  inputSchema: takes({ date: string('The evening’s date at the site, YYYY-MM-DD. Leave it out for tonight.') }),
  outputSchema: gives({
    missing: { type: 'array', items: { type: 'string' } },
    date: DATE,
    times: { type: 'string' },
    dark: { type: ['object', 'null'], description: 'When it is fully dark, or null if it never is' },
    seeing: { type: 'string', enum: SEEING },
    suggested: { type: ['object', 'null'], description: 'The app’s suggested scope and its reason, or null with nothing to shoot' },
    scopes: list,
    note: { type: 'string' },
  }),
  effect: 'none',
  trust: 'untrusted',
  answer({ date: asked }, { settings, choices, now, targets, progress, changesFor }) {
    if (asked !== undefined && !isDate(text(asked))) return refuse(BAD_DATE)
    const mask = maskInUse(settings)
    const { site } = settings
    const missing = missingFrom(settings)
    if (!site || !mask || missing.length) {
      return refuse('A night can’t be planned yet. See what is missing here or in get_setup.', { missing })
    }
    const { tz } = site
    const tonight = tonightAt(now, site)
    const date = asked === undefined ? tonight : text(asked)
    const choice = choiceFor(choices, date)
    const { rigs, filters } = gearOf(settings)
    const worked = plansOn(targets, rigs, { site, trees: mask.points, filters, date, progress })
    const { night, plans } = worked
    const about = { ok: /** @type {const} */ (true), date, times: 'The site’s local time', seeing: choice.seeing }
    if (!night) {
      const note = 'It never gets fully dark at the site on that date, so there is nothing to plan.'
      return { result: { ...about, dark: null, suggested: null, scopes: [], note } }
    }
    const changes = choice.rigId ? changesFor(date, choice.rigId) : []
    const { suggestion, chosen, planned } = choiceOn(worked, choice, changes)
    // Only the clock times: when a target crosses the meridian, or why its turn ends, would say more
    // of where the site is and how high its trees are.
    const span = (/** @type {{ start: Date, end: Date }} */ { start, end }) => ({
      start: clockTime(start, tz),
      end: clockTime(end, tz),
      minutes: minutesBetween(start, end),
    })
    const scopes = plans.map((plan) => {
      const isChosen = plan === chosen && planned !== null
      const blocks = isChosen ? planned.blocks : plan.blocks
      const from = isChosen ? planned.from : null
      const small = leavesOut(plan) ? ' Targets too small for this scope are left out.' : ''
      return {
        scopeId: plan.rig.id,
        name: plan.rig.name,
        ...(isChosen && { chosen: true }),
        ...(from && { replannedAt: clockTime(from, tz) }),
        targets: planRows({ ...plan, blocks }).map(({ target, filter, score, blocks: turns }) => ({
          name: target.names[0] ?? target.id,
          filter: filter.name,
          score: Math.round(score.total),
          turns: turns.map(span),
        })),
        ...(!blocks.length && { note: from ? 'Nothing fits in the rest of the night.' : `${sentence(NOTHING_FITS)}${small}` }),
      }
    })
    return {
      result: {
        ...about,
        dark: span(night),
        suggested: suggestion && {
          scopeId: suggestion.rigId,
          reason: suggestionLine(suggestion, plans, date === tonight ? null : date),
        },
        scopes,
        ...(clocksChange(night, tz) && {
          note: 'The clocks change during this night, so go by the minutes for how long each turn is.',
        }),
      },
    }
  },
})

const setNight = toolOf({
  name: 'set_night',
  title: 'Set a night’s seeing or scope',
  description: `${FIRST} For one night, marks the seeing, chooses the scope to set up, or both. The seeing changes which scope the app suggests. Choose a scope only when the person has decided. Call get_night_plan again afterward.`,
  inputSchema: takes(
    {
      date: DATE,
      seeing: { type: 'string', enum: SEEING, description: 'The seeing expected' },
      scopeId: string('The scope to set up, from get_setup'),
    },
    ['date'],
  ),
  outputSchema: saved,
  effect: 'modifies',
  trust: 'trusted',
  answer({ date: asked, seeing: marked, scopeId }, { settings, choices }) {
    const date = text(asked)
    if (!isDate(date)) return refuse(BAD_DATE)
    if (marked === undefined && scopeId === undefined) return refuse('Give seeing, scopeId or both.')
    const seeing = SEEING.find((known) => known === marked)
    if (marked !== undefined && !seeing) return refuse('The seeing must be steady, average or poor. Nothing was changed.')
    const rig = settings.rigs.find(({ id }) => id === scopeId)
    if (scopeId !== undefined && !rig) return refuse(NO_SCOPE)
    const was = choiceFor(choices, date)
    const night = eveningName(date)
    const words = seeing
      ? `marked the seeing on ${night} as ${seeing}${rig ? ` and chose ${rig.name} for it` : ''}`
      : `chose ${rig?.name} for ${night}`
    return {
      result: { ok: true, message: 'The night is set.' },
      change: {
        kind: 'night',
        date,
        before: { ...(rig && { rigId: was.rigId }), ...(seeing && { seeing: was.seeing }) },
        after: { ...(rig && { rigId: rig.id }), ...(seeing && { seeing }) },
        text: `An agent ${words}`,
      },
    }
  },
})

/** @type {AgentTool[]} */
export const AGENT_TOOLS = [guide, getSetup, setSite, saveScope, saveFilter, getNightPlan, setNight]

/**
 * @template {{ id: string }} T
 * @param {T[]} items
 * @param {string} id
 * @param {T | null} value  null to take it out
 * @returns {T[]} in the same order, with a new one at the end
 */
function putIn(items, id, value) {
  if (!value) return items.filter((item) => item.id !== id)
  return items.some((item) => item.id === id) ? items.map((item) => (item.id === id ? value : item)) : [...items, value]
}

/**
 * @template {Changeable} S
 * @param {Edit} edit
 * @param {'before' | 'after'} side
 * @param {S} state
 * @returns {S} with the one thing the edit touched as it was before or after it, and nothing else changed
 */
function put(edit, side, state) {
  const { settings, choices } = state
  if (edit.kind === 'night') return { ...state, choices: withChoice(choices, edit.date, edit[side]) }
  if (edit.kind === 'site') return { ...state, settings: { ...settings, site: edit[side] } }
  if (edit.kind === 'rigs') return { ...state, settings: { ...settings, rigs: putIn(settings.rigs, edit.id, edit[side]) } }
  return { ...state, settings: { ...settings, filters: putIn(settings.filters, edit.id, edit[side]) } }
}

/**
 * @template {Changeable} S
 * @param {Edit} edit
 * @param {S} state
 * @returns {S} with the change made
 */
export const applied = (edit, state) => put(edit, 'after', state)

/**
 * @template {Changeable} S
 * @param {Edit} edit
 * @param {S} state
 * @returns {S} with the change taken back. Look with `isInForce` first, so that nothing later is lost.
 */
export const taken = (edit, state) => put(edit, 'before', state)

/**
 * @param {Edit} edit
 * @param {Changeable} state
 * @returns {boolean} whether what it touched is still as it left it
 */
export function isInForce(edit, { settings, choices }) {
  const same = (/** @type {unknown} */ now) => JSON.stringify(now) === JSON.stringify(edit.after)
  if (edit.kind === 'site') return same(settings.site)
  if (edit.kind === 'rigs') return same(settings.rigs.find(({ id }) => id === edit.id))
  if (edit.kind === 'filters') return same(settings.filters.find(({ id }) => id === edit.id))
  const { rigId, seeing } = choiceFor(choices, edit.date)
  return same({ ...('rigId' in edit.after && { rigId }), ...('seeing' in edit.after && { seeing }) })
}

/**
 * @template {Edit} E
 * @param {E[]} edits  oldest first
 * @param {Changeable} state
 * @returns {E[]} those that can still be taken back, the last one first, without losing a later change
 *   by the person
 */
export function standing(edits, state) {
  let left = state
  return edits
    .toReversed()
    .filter((edit) => {
      if (!isInForce(edit, left)) return false
      left = taken(edit, left)
      return true
    })
    .reverse()
}
