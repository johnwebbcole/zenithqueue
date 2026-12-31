/**
 * Offer tools to an AI agent in the browser with WebMCP. The API is a draft, so everything that knows
 * its shape is here. There are two: `window.toolManager`, in the draft of December 29, 2026, and
 * `document.modelContext`, which Chrome has had since its trial began and still has in version 159.
 */

/** @typedef {{ name: string, title: string, description: string, inputSchema: object, outputSchema: object }} Described */
/**
 * @typedef {Described & {
 *   effect: 'none' | 'modifies',
 *   trust: 'trusted' | 'untrusted',
 *   execute: (input: unknown) => Promise<unknown>,
 * }} OfferedTool
 */
/** @typedef {{ registerTool?: (tool: object, options?: { signal: AbortSignal }) => Promise<void> }} Registry */
/** @typedef {{ toolManager?: Registry, document?: { modelContext?: Registry } }} Scope  the part of `window` used here */

/** @returns {Scope} */
const here = () => /** @type {Scope} */ (/** @type {unknown} */ (globalThis))

/** @returns {((tool: OfferedTool, signal: AbortSignal) => Promise<void>) | null} */
function registrar(/** @type {Scope} */ scope) {
  const draft = scope.toolManager
  if (typeof draft?.registerTool === 'function') {
    return async ({ name, execute, title, description, inputSchema, outputSchema, effect, trust }, signal) => {
      const annotations = { effectHint: effect, outputTrustHint: trust }
      const naturalLanguageProperties = { title, description, inputSchema, outputSchema, annotations }
      await draft.registerTool?.({ name, execute, naturalLanguageProperties, signal })
    }
  }
  const chrome = scope.document?.modelContext
  if (typeof chrome?.registerTool === 'function') {
    return async ({ effect, trust, ...tool }, signal) => {
      const annotations = { readOnlyHint: effect === 'none', untrustedContentHint: trust === 'untrusted' }
      await chrome.registerTool?.({ ...tool, annotations }, { signal })
    }
  }
  return null
}

/**
 * @param {Scope} [scope]
 * @returns {boolean} whether this browser can offer tools to an agent
 */
export const hasWebMcp = (scope = here()) => registrar(scope) !== null

/**
 * @param {OfferedTool[]} tools
 * @param {{ scope?: Scope, onrefused?: () => void }} [options]  `onrefused` is called once if the
 *   browser won't take a tool. The rest are still offered.
 * @returns {() => void} call to take them all back
 */
export function offerTools(tools, { scope = here(), onrefused } = {}) {
  const register = registrar(scope)
  // There is no call to take a tool back. Aborting the signal given with it does that.
  const stop = new AbortController()
  if (!register) return () => {}
  Promise.allSettled(tools.map((tool) => register(tool, stop.signal))).then((all) => {
    if (!stop.signal.aborted && all.some(({ status }) => status === 'rejected')) onrefused?.()
  })
  return () => stop.abort()
}
