/**
 * Send unexpected errors to the owner's Sentry project, in the published app only. This is the one
 * file that touches Sentry's SDK. What a report may say is decided in core/errorReport.js, and
 * whether this visit sends any in core/visitGates.js.
 *
 * The SDK is used through a client of its own instead of `Sentry.init`, so it changes nothing in the
 * page, records no clicks, requests or console output, and leaves the parts the app doesn't use out
 * of the build.
 */
import { browserOf, cleanReport } from './core/errorReport.js'
import { visitMayBeReported } from './core/visitGates.js'

/** The most errors sent in one visit, so that a loop can't use up the quota. */
const MOST = 10

/** Stands for anything thrown that isn't an error, since it can hold whatever the app was working on. */
const NOT_AN_ERROR = { exception: { values: [{ type: 'Error', value: 'The value thrown is not an error' }] } }

/**
 * Everything the SDK could collect by itself, all off. The type makes an update that adds something
 * fail the type check.
 * @type {import('@sentry/browser').ExhaustiveDataCollection}
 */
const COLLECT_NOTHING = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: false, response: false },
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  hostName: false,
  stackFrameVariables: false,
  frameContextLines: 0,
}

/** @typedef {(thrown: unknown) => void} ReportError */
/** @typedef {{ dsn: string, release: string, environment: string, userAgent: string }} Build */
/**
 * @typedef {object} Destination
 * @property {string | undefined} dsn  where Sentry takes this project's reports. Without it, nothing happens.
 * @property {import('./core/visitGates.js').Visit} visit
 * @property {Pick<EventTarget, 'addEventListener' | 'removeEventListener'>} page  `window`
 * @property {(run: () => void) => void} [afterFirstFrame]
 * @property {(build: Build) => Promise<ReportError>} [connect]
 */
/** @typedef {Omit<Build, 'dsn'> & Destination} Options */

/**
 * Load the SDK.
 * @param {Build} build
 * @returns {Promise<ReportError>}
 */
async function connectToSentry({ dsn, release, environment, userAgent }) {
  const { BrowserClient, Scope, defaultStackParser, linkedErrorsIntegration, makeFetchTransport } = await import('@sentry/browser')
  const browser = browserOf(userAgent)
  let sent = 0
  const client = new BrowserClient({
    dsn,
    release,
    environment,
    stackParser: defaultStackParser,
    transport: makeFetchTransport,
    transportOptions: { fetchOptions: { credentials: 'omit', referrerPolicy: 'no-referrer' } },
    // Adds what caused an error, which is the only extra.
    integrations: [linkedErrorsIntegration()],
    dataCollection: COLLECT_NOTHING,
    enhanceFetchErrorMessages: false,
    maxBreadcrumbs: 0,
    sendClientReports: false,
    beforeSend: (event) => {
      const report = sent < MOST ? cleanReport({ ...event, contexts: { browser } }) : null
      if (report) sent += 1
      return /** @type {typeof event | null} */ (report)
    },
  })
  const scope = new Scope()
  scope.setClient(client)
  client.init()
  return (thrown) => {
    if (thrown instanceof Error) scope.captureException(thrown)
    else scope.captureEvent(structuredClone(NOT_AN_ERROR))
  }
}

/** @param {() => void} run  called once something has been drawn */
const afterDrawing = (run) => void requestAnimationFrame(() => setTimeout(run))

/**
 * Listen for errors nothing else caught. Those that come before the SDK has loaded are kept, and
 * sent when it has. A report that can't be sent is dropped.
 * @param {Options} options
 * @returns {void}
 */
export function startErrorReporting({ dsn, visit, page, afterFirstFrame = afterDrawing, connect = connectToSentry, ...build }) {
  if (!dsn || !visitMayBeReported(visit)) return
  /** @type {unknown[]} */
  const early = []
  /** @type {ReportError} */
  let report = (thrown) => {
    if (early.length < MOST) early.push(thrown)
  }
  /** @param {Event} event */
  const onError = (event) => {
    const { error } = /** @type {ErrorEvent} */ (event)
    // The browser gives no error for another site's script, and nothing of use about it.
    if (error !== undefined && error !== null) report(error)
  }
  /** @param {Event} event */
  const onRejection = (event) => report(/** @type {PromiseRejectionEvent} */ (event).reason)
  page.addEventListener('error', onError)
  page.addEventListener('unhandledrejection', onRejection)

  afterFirstFrame(async () => {
    try {
      report = await connect({ dsn, ...build })
      for (const thrown of early.splice(0)) report(thrown)
    } catch {
      // Blocked or offline. The app is the same without it.
      page.removeEventListener('error', onError)
      page.removeEventListener('unhandledrejection', onRejection)
    }
  })
}
