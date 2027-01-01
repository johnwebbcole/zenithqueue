/**
 * What a report of an unexpected error may say (D-49). A report is built here from a list of fields,
 * and each is checked, so whatever else the SDK adds is never sent. Nothing about the person's site,
 * tree line, plans, files or keys can be in it.
 */

/** @typedef {{ name: string, version: string }} Browser  `version` is the major one */
/** @typedef {{ filename: string, function?: string, lineno?: number, colno?: number }} Frame */
/** @typedef {{ type: string, value: string, stacktrace?: { frames: Frame[] } }} ReportedError */
/**
 * @typedef {object} Report
 * @property {string} [event_id]  random, and new for each report
 * @property {number} [timestamp]  in seconds, UTC
 * @property {'javascript'} platform
 * @property {'error'} level
 * @property {string} [release]
 * @property {string} [environment]
 * @property {{ browser?: Browser }} contexts
 * @property {{ values: ReportedError[] }} exception  the error and what caused it
 */

/** What stands for anything that isn't on a list. */
const REMOVED = '[removed]'
/** The most characters of a message that are read. */
const LONGEST = 300
/** The most errors in one chain. */
const CHAIN = 10
/** The most frames of one error. */
const DEPTH = 50

/** The errors browsers throw. Any other name is sent as `Error`, since code can set it to anything. */
const TYPES = new Set(
  `Error AggregateError EvalError InternalError RangeError ReferenceError SyntaxError TypeError URIError
  AbortError ConstraintError DataCloneError DataError EncodingError HierarchyRequestError InUseAttributeError
  InvalidAccessError InvalidCharacterError InvalidModificationError InvalidNodeTypeError InvalidStateError
  NamespaceError NetworkError NoModificationAllowedError NotAllowedError NotFoundError NotReadableError
  NotSupportedError OperationError OverconstrainedError QuotaExceededError ReadOnlyError SecurityError
  TimeoutError TransactionInactiveError UnknownError VersionError WrongDocumentError`.split(/\s+/),
)

/**
 * The only words a message keeps. Messages can quote a file, a time zone or a name with no quotation
 * marks round it, so the words browsers and the app use in them are listed instead. Leave out any
 * that could describe where someone lives.
 */
const WORDS = new Set(
  `a aborted access active after all allowed already an and another any app argument arguments array as
  assign assignment at attempt be because been before being both browser buffer but by call called can
  can't cannot canvas changed circular class closed complete connection constant constructor context
  convert converting could couldn't create created current data database declaration defined delete
  denied descriptor destructured did didn't document does doesn't element empty end error evaluating
  exceeded execute executing expected expression extensible failed fetch file finished for found from
  function getter global had has have horizon host identifier image implemented in index initialization
  initialize input instance instanceof invalid is isn't iterable iterator json key keys last length
  lexical load loaded local long longer many map match maximum memory method mime missing module more
  must name need network new no node non not null number object of on one only open operation or out
  page parameter parse parsing permission picture pictures points previews private promise properties
  property prototype provided quota range reached read reading receiver recursion reduce reference
  regular request required resource response result return returned running script secure service set
  setter setting settings size specified stack start state storage store string structure such symbol
  syntax target than that the there this thrown time to token too transaction type undefined unexpected
  unique unknown unsupported use used user valid value variable version was while window with within
  without worker write yet zone`.split(/\s+/),
)

/** A word, with the punctuation that can be round it. */
const WORD = /^\(*([\p{L}'’]+)[).,:;!?]*$/u
/** From the first quotation mark to the last, since what is quoted can hold some of its own. */
const QUOTED = /(^|[^\p{L}])["'“‘`«].*["'”’`»](?!\p{L})/su

/**
 * @param {string} version
 * @param {string} commit
 * @returns {string} what Sentry calls the build, in the app and when its source maps are uploaded
 */
export function releaseName(version, commit) {
  return `zenithqueue@${version}+${commit}`
}

/**
 * @param {string} message  an error's
 * @returns {string} its ordinary words, with everything else replaced: numbers, quoted text, file
 *   names, addresses, names and any other word not on the list
 */
export function cleanMessage(message) {
  const words = message
    .slice(0, LONGEST)
    .replace(QUOTED, `$1${REMOVED}`)
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      // Quoted text has gone already, leaving its brackets and full stops.
      if (/^\(*\[removed\][).,:;]*$/.test(word)) return word
      const letters = WORD.exec(word)?.[1]?.toLowerCase().replaceAll('’', "'")
      return letters && WORDS.has(letters) ? word : REMOVED
    })
  return words.filter((word, i) => word !== REMOVED || words[i - 1] !== REMOVED).join(' ')
}

/** Checked in order, since most browsers also name the ones they are made from. */
const BROWSERS = /** @type {const} */ ([
  ['Edge', /\bEdg(?:e|A|iOS)?\/(\d+)/],
  ['Opera', /\bOPR\/(\d+)/],
  ['Samsung Internet', /\bSamsungBrowser\/(\d+)/],
  ['Firefox', /\b(?:Firefox|FxiOS)\/(\d+)/],
  ['Chrome', /\b(?:Chrome|CriOS)\/(\d+)/],
  ['Safari', /\bVersion\/(\d+)\S* (?:Mobile\/\S+ )?Safari\//],
])

/**
 * @param {string} userAgent
 * @returns {Browser | undefined} undefined for one not on the list
 */
export function browserOf(userAgent) {
  for (const [name, pattern] of BROWSERS) {
    const version = pattern.exec(userAgent)?.[1]
    if (version) return { name, version }
  }
  return undefined
}

/**
 * @param {unknown} value
 * @returns {Record<string, unknown>} its fields, or none if it isn't an object
 */
const fields = (value) => (value && typeof value === 'object' ? /** @type {Record<string, unknown>} */ (value) : {})

/**
 * @param {unknown} value
 * @param {RegExp} pattern
 * @returns {string | undefined} the value if it is text of the right form
 */
const matching = (value, pattern) => (typeof value === 'string' && pattern.test(value) ? value : undefined)

/** @param {unknown} value  @returns {number | undefined} a line or column */
const position = (value) => (Number.isSafeInteger(value) && Number(value) >= 0 ? Number(value) : undefined)

/**
 * @template {object} T
 * @param {T} object
 * @returns {T} without the fields that are undefined
 */
const filled = (object) => /** @type {T} */ (Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined)))

/**
 * @param {unknown} frame
 * @returns {Frame} with the script's name and never the rest of its address, or with nothing if it
 *   isn't one of the app's built scripts
 */
function cleanFrame(frame) {
  const { filename, function: name, lineno, colno } = fields(frame)
  const script = typeof filename === 'string' && /^https?:\/\/[^?#]*\/(assets\/[\w.-]+\.js)(?:[?#]|$)/.exec(filename)?.[1]
  if (!script) return { filename: REMOVED }
  return filled({
    filename: `app:///${script}`,
    function: matching(name, /^(?:async |new )?[\w$.<>#]{1,80}$/),
    lineno: position(lineno),
    colno: position(colno),
  })
}

/** @param {unknown} error  @returns {ReportedError} */
function cleanError(error) {
  const { type, value, stacktrace } = fields(error)
  const { frames } = fields(stacktrace)
  const cleaned = {
    type: typeof type === 'string' && TYPES.has(type) ? type : 'Error',
    value: typeof value === 'string' ? cleanMessage(value) : REMOVED,
  }
  // The last frame is where it was thrown.
  return Array.isArray(frames) && frames.length
    ? { ...cleaned, stacktrace: { frames: frames.slice(-DEPTH).map(cleanFrame) } }
    : cleaned
}

/**
 * @param {unknown} event  what the SDK is about to send
 * @returns {Report | null} a new report holding only what is on the list, or null if there is no
 *   error in it, it can't be cleaned, or none of the app's own code was running
 */
export function cleanReport(event) {
  try {
    const { event_id, timestamp, release, environment, contexts, exception } = fields(event)
    const { values: errors } = fields(exception)
    if (!Array.isArray(errors) || !errors.length) return null
    const values = errors.slice(0, CHAIN).map(cleanError)
    const frames = values.flatMap(({ stacktrace }) => stacktrace?.frames ?? [])
    // Such as a browser extension's.
    if (frames.length && frames.every(({ filename }) => filename === REMOVED)) return null

    const { name, version } = fields(fields(contexts).browser)
    const known = BROWSERS.find(([listed]) => listed === name)?.[0]
    const major = matching(version, /^\d{1,4}$/)
    return filled({
      event_id: matching(event_id, /^[0-9a-f]{32}$/),
      timestamp: typeof timestamp === 'number' && Number.isFinite(timestamp) ? timestamp : undefined,
      platform: /** @type {const} */ ('javascript'),
      level: /** @type {const} */ ('error'),
      release: matching(release, /^zenithqueue@[\d.]+\+[0-9a-z]+$/),
      environment: matching(environment, /^[a-z]+$/),
      contexts: known && major ? { browser: { name: known, version: major } } : {},
      exception: { values },
    })
  } catch {
    return null
  }
}
