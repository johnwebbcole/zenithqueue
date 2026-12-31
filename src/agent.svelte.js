/** Lets an AI agent in the browser use the app, once the person turns it on (D-49). */
import { AGENT_TOOLS, applied, standing, taken } from './core/agentTools.js'
import { loadChanges } from './core/nextUp.js'
import { loadAgentAccess, saveAgentAccess } from './core/settings.js'
import { askToKeepData } from './keeping.svelte.js'
import { hasWebMcp, offerTools } from './platform/webmcp.js'
import { targets } from './previews.svelte.js'
import { choose, nights, progress, setGear, settings } from './state.svelte.js'

/** @typedef {import('./core/agentTools.js').AgentChange} AgentChange */

class Agent {
  /** Whether this browser can offer tools at all. */
  supported = $state(hasWebMcp())
  on = $state(loadAgentAccess(localStorage))
  /** Whether the browser wouldn't take some of the tools. */
  refused = $state(false)
  /** What agents changed and the person hasn't dismissed, oldest first. Each can still be undone. @type {AgentChange[]} */
  changes = $state.raw([])
}

export const agent = new Agent()

/** Plain copies. A tool's answer leaves the app, and mustn't carry its live state. */
const changeable = () => ({ settings: $state.snapshot(settings), choices: $state.snapshot(nights.choices) })

/**
 * Make or take back the one thing a change touched, the way the screens do.
 * @param {AgentChange} change
 * @param {'before' | 'after'} side
 */
function make(change, side) {
  if (change.kind === 'night') return choose(change.date, change[side])
  const next = (side === 'after' ? applied : taken)(change, changeable()).settings
  if (change.kind === 'site') settings.site = next.site
  else setGear(next)
}

const FAILED = 'Something went wrong in the app, so there is no answer. Tell the person.'

/**
 * @param {import('./core/agentTools.js').AgentTool} tool
 * @param {unknown} input
 * @returns {import('./core/agentTools.js').Answer['result']}
 */
function use(tool, input) {
  // One called just before access was turned off can still arrive.
  if (!agent.on) return { ok: false, error: 'The person has turned off agent access.' }
  try {
    const { result, change } = tool.run(input, {
      ...changeable(),
      now: new Date(),
      targets: targets(),
      progress: $state.snapshot(progress()),
      changesFor: (date, rigId) => loadChanges(localStorage, { date, rigId }),
    })
    if (change) {
      make(change, 'after')
      agent.changes = [...agent.changes, change]
      if (change.kind === 'site') askToKeepData()
    }
    return result
  } catch {
    // Not the error's own words, which could hold something private.
    return { ok: false, error: FAILED }
  }
}

/** @type {(() => void) | null} */
let stop = null

/** Offer the tools or take them back, whichever the switch now says. */
function follow() {
  stop?.()
  stop = null
  agent.refused = false
  if (!agent.on) return
  const offered = AGENT_TOOLS.map(({ run, ...tool }) => ({
    ...tool,
    execute: async (/** @type {unknown} */ input) => use({ ...tool, run }, input),
  }))
  stop = offerTools(offered, { onrefused: () => (agent.refused = true) })
}

/**
 * @param {boolean} on  whether an agent may use the app on this device
 * @returns {void}
 */
export function setAgentAccess(on) {
  // First, so that access ends even if the choice can't be saved.
  agent.on = on
  follow()
  saveAgentAccess(localStorage, on)
}

/** Take back the last change an agent made, and nothing else. @returns {void} */
export function undoChange() {
  dropOvertaken()
  const last = agent.changes.at(-1)
  if (!last) return
  make(last, 'before')
  agent.changes = agent.changes.slice(0, -1)
}

/** @returns {void} */
export function dismissChanges() {
  agent.changes = []
}

/** Forget changes to anything changed again since, so that undoing one can't lose later work. @returns {void} */
export function dropOvertaken() {
  if (!agent.changes.length) return
  const kept = standing(agent.changes, changeable())
  if (kept.length < agent.changes.length) agent.changes = kept
}

/** Follow the switch from here on, in this window and any other. Call it once. @returns {void} */
export function startAgents() {
  follow()
  addEventListener('storage', () => {
    const on = loadAgentAccess(localStorage)
    if (on === agent.on) return
    agent.on = on
    follow()
  })
  // As soon as something changes, because changing it back mustn't bring Undo back.
  $effect.root(() => {
    $effect(dropOvertaken)
  })
}
