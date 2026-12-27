/**
 * Read the open issues from GitHub: which issue is next, what each open one waits on, and where the
 * issues, the design's decisions and the roadmap project disagree. The skills in .claude/skills/ use this.
 *
 *   node scripts/roadmap.mjs                       the whole list, in run order
 *   node scripts/roadmap.mjs --json                the same, as JSON
 *   node scripts/roadmap.mjs next [--skip=8,26]    the next ready issue (exit 5 when there is none)
 *   node scripts/roadmap.mjs check [--base=origin/main]   what GitHub runs on a pull request (exit 1 on failure)
 *   node scripts/roadmap.mjs status 8 "In Progress"
 *   node scripts/roadmap.mjs add 27 [--after=9]    add to the project, by default last in its phase
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/** Whose repository and project this is, and the only person whose issues and pull requests count. */
const OWNER = 'johnwebbcole'
const REPO = 'zenithqueue'
const PROJECT = 1
const NOTHING_READY = 5

/** @typedef {'untriaged' | 'ready' | 'needs detail' | 'in progress' | 'in review' | 'blocked' | 'owner' | 'deferred'} State */
/**
 * @typedef {object} Issue
 * @property {number} number
 * @property {string} title
 * @property {string | null} author  login, or null when the account was deleted
 * @property {string} body
 * @property {string[]} labels
 * @property {{ number: number, title: string } | null} milestone
 * @property {number[]} openBlockers
 * @property {number[]} openPrs  the owner's open pull requests that will close it
 */
/**
 * @typedef {object} Item  one row of the roadmap project, in board order
 * @property {string} id
 * @property {number} number
 * @property {boolean} closed
 * @property {string | null} status
 * @property {number | null} milestone
 */
/** @typedef {Issue & { state: State, status: string | null }} Task */

/** @typedef {Pick<Issue, 'number' | 'author' | 'body'>} ClosedIssue */
/** @typedef {Map<string, boolean>} Decisions  every D- and Q- id in the design, and whether it is in force */

const DESIGN_FILE = 'zenithqueue-design.md'
const ROOT = new URL('../', import.meta.url)
const RETIRED = /^(?:Replaced|Answered) by (D-\d+)?/
/** The sections an issue needs before a model can build it, by `kind:` label. */
const SECTIONS = {
  feature: ['Goal', 'Design', 'Interaction model', 'Builds on', 'Proposed approach', 'Out of scope', 'Testing', 'Effort'],
  finding: ['Problem', 'Design', 'Affected files', 'Proposed fix', 'Testing', 'Effort'],
}

const PRIORITIES = ['high', 'medium', 'low']

/**
 * Whether the owner wrote it. Anyone can open an issue on a public repository, and its author can
 * edit it later whatever labels it has, so nothing else makes an issue safe to act on.
 * @param {Pick<Issue, 'author'>} issue
 * @returns {boolean}
 */
const isOwners = (issue) => issue.author === OWNER

/**
 * The value of a `name: value` label.
 * @param {Issue} issue
 * @param {string} name
 * @returns {string | undefined}
 */
export function labelValue(issue, name) {
  return issue.labels.find((l) => l.startsWith(`${name}: `))?.slice(name.length + 2)
}

/**
 * Each row of the design's decision tables: its id, and the text that must not change.
 * That is a decision without its Section column, or a whole question.
 * @param {string} design  the design document's text
 * @returns {[id: string, text: string][]}
 */
function decisionRows(design) {
  return [...design.matchAll(/^\| ([DQ]-\d+) \|(.*)$/gm)].map(([, id = '', rest = '']) => {
    const cells = rest.split('|').map((cell) => cell.trim().replace(/\s+/g, ' '))
    return [id, (id.startsWith('D') ? cells.slice(0, 1) : cells).join(' | ')]
  })
}

/**
 * The decisions and open questions listed in the design's tables.
 * @param {string} design  the design document's text
 * @returns {Decisions}
 */
export function readDecisions(design) {
  return new Map(decisionRows(design).map(([id, text]) => [id, !RETIRED.test(text)]))
}

/**
 * Rows changed in a way that issues citing them would not notice.
 * @param {string} before  the design as it was
 * @param {string} after  the design now
 * @returns {string[]}
 */
export function rewordedDecisions(before, after) {
  const found = []
  const rows = decisionRows(after)
  const now = new Map(rows)
  const inForce = readDecisions(after)
  for (const id of now.keys())
    if (rows.filter((row) => row[0] === id).length > 1) found.push(`${id} is used by more than one row`)
  // Where an id is repeated, the first row is the original.
  const first = new Map([...rows].reverse())
  for (const [id, old] of decisionRows(before)) {
    const text = first.get(id)
    if (text === undefined) found.push(`${id} was removed. Mark it replaced instead`)
    else if (text !== old) {
      const by = RETIRED.test(old) ? undefined : RETIRED.exec(text)?.[1]
      if (!by) found.push(`${id} was reworded. Restore it, and add a new ID for the change`)
      else if (!inForce.get(by)) found.push(`${id} is replaced by ${by}, which is not in force`)
    }
  }
  return found
}

/**
 * The text under each `##` heading, without template comments.
 * @param {string} body
 * @returns {Map<string, string>}
 */
function sectionsOf(body) {
  const parts = body.replace(/\r/g, '').replace(/<!--[\s\S]*?-->/g, '').split(/^## +/m).slice(1)
  return new Map(
    parts.map((part) => {
      const [heading = '', ...text] = part.split('\n')
      return [heading.trim(), text.join('\n').trim()]
    }),
  )
}

/**
 * Decisions a text cites that are unknown or no longer in force.
 * @param {string} body
 * @param {Decisions} decisions
 * @returns {string[]}
 */
function staleCitations(body, decisions) {
  const found = []
  for (const id of new Set(body.match(/\b[DQ]-\d+\b/g))) {
    if (!decisions.has(id)) found.push(`cites ${id}, which is not in the design`)
    else if (!decisions.get(id)) found.push(`cites ${id}, which has been replaced or answered`)
  }
  return found
}

/**
 * The owner's closed issues whose code may follow a decision that has since changed.
 * @param {ClosedIssue[]} closed
 * @param {Decisions} decisions
 * @returns {string[]}
 */
export function finishedWork(closed, decisions) {
  return closed
    .filter(isOwners)
    .flatMap(({ number, body }) => staleCitations(body, decisions).map((s) => `#${number} ${s}`))
}

/**
 * What a change to the design does to its decisions and the issues citing them. It fails only for
 * what the change caused, so one stale issue can't block every pull request.
 * @param {string} before  the design without the change
 * @param {string} after  the design with it
 * @param {Issue[]} issues  open issues
 * @param {ClosedIssue[]} closed
 * @returns {{ failures: string[], warnings: string[] }}
 */
export function checkDecisions(before, after, issues, closed) {
  const [was, now] = [readDecisions(before), readDecisions(after)]
  const failures = rewordedDecisions(before, after)
  /** @type {string[]} */
  const warnings = []
  for (const issue of issues.filter(isOwners)) {
    const already = missingDetail(issue, was)
    for (const lack of missingDetail(issue, now))
      (already.includes(lack) ? warnings : failures).push(`#${issue.number} ${lack}`)
  }
  for (const line of finishedWork(closed, now))
    warnings.push(`${line.replace(' cites', ' is finished, but cites')}. Check the code`)
  return { failures, warnings }
}

/**
 * What an issue lacks before it can be built without contradicting the design.
 * Owner and deferred issues aren't built, so they only need their citations to be current.
 * @param {Issue} issue
 * @param {Decisions} decisions
 * @returns {string[]}
 */
export function missingDetail(issue, decisions) {
  const found = []
  if (!issue.labels.includes('owner') && !issue.labels.includes('deferred')) {
    const sections = sectionsOf(issue.body)
    const needed = labelValue(issue, 'kind') === 'finding' ? SECTIONS.finding : SECTIONS.feature
    for (const name of needed) if (!sections.get(name)) found.push(`has no "${name}" section`)
    if (sections.get('Design') && !/\bD-\d+\b/.test(sections.get('Design') ?? ''))
      found.push('cites no decision in its "Design" section')
  }
  found.push(...staleCitations(issue.body, decisions))
  return found
}

/**
 * What stops an open issue from being started, if anything.
 * @param {Issue} issue
 * @param {string | null} status  its Status in the project
 * @param {Decisions} decisions
 * @returns {State}
 */
export function stateOf(issue, status, decisions) {
  if (!isOwners(issue)) return 'untriaged'
  if (issue.labels.includes('deferred')) return 'deferred'
  if (issue.labels.includes('owner')) return 'owner'
  if (issue.openPrs.length) return 'in review'
  if (issue.openBlockers.length) return 'blocked'
  if (status === 'In Progress') return 'in progress'
  return missingDetail(issue, decisions).length ? 'needs detail' : 'ready'
}

/**
 * Open issues in run order: earliest milestone, highest priority, lowest number.
 * @param {Issue[]} issues
 * @param {Item[]} items
 * @param {Decisions} decisions
 * @returns {Task[]}
 */
export function runOrder(issues, items, decisions) {
  const statuses = new Map(items.map((i) => [i.number, i.status]))
  /** @param {Issue} i */
  const phase = (i) => i.milestone?.number ?? Infinity
  /** @param {Issue} i */
  const rank = (i) => {
    const at = PRIORITIES.indexOf(labelValue(i, 'priority') ?? '')
    return at < 0 ? PRIORITIES.length : at
  }
  return issues
    .map((issue) => {
      const status = statuses.get(issue.number) ?? null
      return { ...issue, status, state: stateOf(issue, status, decisions) }
    })
    .sort((a, b) => {
      const byPhase = phase(a) === phase(b) ? 0 : phase(a) - phase(b)
      return byPhase || rank(a) - rank(b) || a.number - b.number
    })
}

/**
 * The first issue that can be started.
 * @param {Task[]} tasks  in run order
 * @param {number[]} [skip]
 * @returns {Task | undefined}
 */
export function nextReady(tasks, skip = []) {
  return tasks.find((t) => t.state === 'ready' && !skip.includes(t.number))
}

/**
 * Places where the owner's issues and the project disagree with AGENTS.md or each other.
 * @param {Issue[]} issues
 * @param {Item[]} items
 * @param {Decisions} decisions
 * @returns {string[]}
 */
export function problems(issues, items, decisions) {
  const found = []
  const position = new Map(items.map((item, at) => [item.number, at]))
  for (const issue of issues.filter(isOwners)) {
    const at = position.get(issue.number)
    if (at === undefined) found.push(`#${issue.number} is not in the roadmap project`)
    if (!issue.milestone) found.push(`#${issue.number} has no milestone`)
    // Owner work is not done by a model, so it needs no model label.
    const needed = issue.labels.includes('owner')
      ? ['kind', 'category', 'priority']
      : ['kind', 'category', 'priority', 'model']
    for (const name of needed) {
      const count = issue.labels.filter((l) => l.startsWith(`${name}: `)).length
      if (count !== 1) found.push(`#${issue.number} has ${count} "${name}:" labels, not one`)
    }
    for (const lack of missingDetail(issue, decisions)) found.push(`#${issue.number} ${lack}`)
    for (const blocker of issue.openBlockers) {
      const before = position.get(blocker)
      if (at !== undefined && before !== undefined && before > at)
        found.push(`#${issue.number} is listed above #${blocker}, which blocks it`)
    }
  }
  for (const item of items) {
    if (item.closed && item.status !== 'Done') found.push(`#${item.number} is closed but not Done`)
    if (!item.closed && item.status === 'Done') found.push(`#${item.number} is Done but still open`)
  }
  return found
}

/**
 * The project row a new issue goes after: the last one in its own phase or an earlier one.
 * @param {Item[]} items
 * @param {number} number
 * @param {number | null} milestone
 * @returns {Item | undefined}
 */
export function placeAfter(items, number, milestone) {
  return items.findLast(
    (i) => i.number !== number && (milestone === null || (i.milestone ?? Infinity) <= milestone),
  )
}

/**
 * @param {string[]} args
 * @returns {string}
 */
function gh(args) {
  return execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
}

/**
 * Run a paginated query and return each page's data.
 * @param {string} query
 * @returns {any[]}
 */
function pages(query) {
  const out = gh(['api', 'graphql', '--paginate', '--slurp', '-f', `query=${query}`])
  return JSON.parse(out).map((/** @type {any} */ page) => page.data)
}

/**
 * An issue as GitHub's API returns it, in the form used here. Someone else's pull request can claim
 * to close any issue, so only the owner's, from this repository, count.
 * @param {any} node
 * @returns {Issue}
 */
export function toIssue(node) {
  return {
    number: node.number,
    title: node.title,
    author: node.author?.login ?? null,
    body: node.body,
    labels: node.labels.nodes.map((/** @type {any} */ l) => l.name),
    milestone: node.milestone,
    openBlockers: node.blockedBy.nodes
      .filter((/** @type {any} */ b) => b.state === 'OPEN')
      .map((/** @type {any} */ b) => b.number),
    openPrs: node.closedByPullRequestsReferences.nodes
      .filter((/** @type {any} */ p) => p.state === 'OPEN' && !p.isCrossRepository && p.author?.login === OWNER)
      .map((/** @type {any} */ p) => p.number),
  }
}

/** @returns {Issue[]} every open issue */
function readIssues() {
  const query = `query($endCursor: String) { repository(owner: "${OWNER}", name: "${REPO}") {
    issues(first: 100, after: $endCursor, states: OPEN) { pageInfo { hasNextPage endCursor } nodes {
      number title author { login } body milestone { number title } labels(first: 30) { nodes { name } }
      blockedBy(first: 50) { nodes { number state } }
      closedByPullRequestsReferences(first: 50, includeClosedPrs: false) { nodes {
        number state isCrossRepository author { login } } }
    } } } }`
  return pages(query)
    .flatMap((data) => data.repository.issues.nodes)
    .map(toIssue)
}

/** @returns {ClosedIssue[]} every issue that was finished, not dropped */
function readClosed() {
  const query = `query($endCursor: String) { repository(owner: "${OWNER}", name: "${REPO}") {
    issues(first: 100, after: $endCursor, states: CLOSED) { pageInfo { hasNextPage endCursor }
      nodes { number author { login } body stateReason } } } }`
  return pages(query)
    .flatMap((data) => data.repository.issues.nodes)
    .filter((/** @type {any} */ n) => n.stateReason === 'COMPLETED')
    .map((/** @type {any} */ n) => ({ number: n.number, author: n.author?.login ?? null, body: n.body }))
}

/** @returns {string} the design in the working copy */
const readDesign = () => readFileSync(new URL(DESIGN_FILE, ROOT), 'utf8')

/**
 * The design where this branch left the base, so a branch that is only behind isn't blamed.
 * @param {string} base
 * @returns {string}
 */
function readBaseDesign(base) {
  /** @param {string[]} args */
  const git = (args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' })
  return git(['show', `${git(['merge-base', 'HEAD', base]).trim()}:${DESIGN_FILE}`])
}

/** @param {string} base */
function check(base) {
  const { failures, warnings } = checkDecisions(readBaseDesign(base), readDesign(), readIssues(), readClosed())
  // GitHub shows lines that start this way on the pull request.
  const mark = (/** @type {string} */ level) => (process.env.GITHUB_ACTIONS ? `::${level}::` : `${level}: `)
  for (const line of warnings) console.log(mark('warning') + line)
  for (const line of failures) console.log(mark('error') + line)
  console.log(failures.length ? 'See "To change a decision" in the design' : 'The decisions and issues agree')
  if (failures.length) process.exitCode = 1
}

/** @returns {Item[]} every issue in the project, in board order */
function readItems() {
  const query = `query($endCursor: String) { user(login: "${OWNER}") { projectV2(number: ${PROJECT}) {
    items(first: 100, after: $endCursor) { pageInfo { hasNextPage endCursor } nodes { id
      fieldValueByName(name: "Status") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
      content { ... on Issue { number state milestone { number } } }
    } } } } }`
  return pages(query)
    .flatMap((data) => data.user.projectV2.items.nodes)
    .filter((/** @type {any} */ n) => n.content?.number)
    .map((/** @type {any} */ n) => ({
      id: n.id,
      number: n.content.number,
      closed: n.content.state === 'CLOSED',
      status: n.fieldValueByName?.name ?? null,
      milestone: n.content.milestone?.number ?? null,
    }))
}

/** @returns {{ id: string, fieldId: string, options: { id: string, name: string }[] }} */
function readProject() {
  const query = `{ user(login: "${OWNER}") { projectV2(number: ${PROJECT}) { id
    field(name: "Status") { ... on ProjectV2SingleSelectField { id options { id name } } } } } }`
  const project = JSON.parse(gh(['api', 'graphql', '-f', `query=${query}`])).data.user.projectV2
  return { id: project.id, fieldId: project.field.id, options: project.field.options }
}

/**
 * @param {number} number
 * @param {string} name
 */
function setStatus(number, name) {
  const project = readProject()
  const option = project.options.find((o) => o.name === name)
  if (!option) throw new Error(`Status must be one of: ${project.options.map((o) => o.name).join(', ')}`)
  const item = readItems().find((i) => i.number === number)
  if (!item) throw new Error(`#${number} is not in the project. Add it first.`)
  gh(['project', 'item-edit', '--id', item.id, '--project-id', project.id]
    .concat(['--field-id', project.fieldId, '--single-select-option-id', option.id]))
  console.log(`#${number} is ${name}`)
}

/**
 * @param {number} number
 * @param {number | undefined} afterNumber
 */
function addToProject(number, afterNumber) {
  const items = readItems()
  const issue = readIssues().find((i) => i.number === number)
  if (!issue) throw new Error(`#${number} is not an open issue`)
  const after = afterNumber
    ? items.find((i) => i.number === afterNumber)
    : placeAfter(items, number, issue.milestone?.number ?? null)
  if (afterNumber && !after) throw new Error(`#${afterNumber} is not in the project`)

  const url = `https://github.com/${OWNER}/${REPO}/issues/${number}`
  const added = gh(['project', 'item-add', String(PROJECT), '--owner', OWNER, '--url', url, '--format', 'json'])
  const position = [`projectId: "${readProject().id}"`, `itemId: "${JSON.parse(added).id}"`]
  if (after) position.push(`afterId: "${after.id}"`)
  gh(['api', 'graphql', '-f', `query=mutation { updateProjectV2ItemPosition(input: {
    ${position.join(', ')} }) { clientMutationId } }`])
  console.log(`#${number} is in the project, ${after ? `after #${after.number}` : 'at the top'}`)
}

/**
 * @param {Task} task
 * @returns {string}
 */
function describe(task) {
  const numbers = task.state === 'blocked' ? task.openBlockers : task.state === 'in review' ? task.openPrs : []
  const detail = numbers.length
    ? ` ${task.state === 'blocked' ? 'by' : 'as PR'} ${numbers.map((n) => `#${n}`).join(', ')}`
    : task.state === 'untriaged' ? ` from ${task.author ?? 'a deleted account'}` : ''
  const tags = [labelValue(task, 'priority'), labelValue(task, 'model')].filter(Boolean).join(', ')
  return `  #${task.number} [${task.state}${detail}] ${task.title} (${tags})`
}

/** @param {string[]} argv */
function main(argv) {
  const words = argv.filter((a) => !a.startsWith('--'))
  /** @param {string} name */
  const flag = (name) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3)
  const [command, target, value] = words

  if (command === 'status' && Number(target) && value) return setStatus(Number(target), value)
  if (command === 'add' && Number(target)) {
    const after = flag('after')
    return addToProject(Number(target), after ? Number(after) : undefined)
  }
  const base = flag('base') ?? 'origin/main'
  if (command === 'check') return check(base)
  if (command && command !== 'next') throw new Error('Usage: roadmap.mjs [next | check | status <n> <status> | add <n>]')

  const issues = readIssues()
  const items = readItems()
  const design = readDesign()
  const decisions = readDecisions(design)
  const tasks = runOrder(issues, items, decisions)
  if (command === 'next') {
    const skip = (flag('skip') ?? '').split(',').map(Number)
    const next = nextReady(tasks, skip)
    console.log(next ? JSON.stringify({ ...next, model: labelValue(next, 'model') }) : 'nothing is ready')
    if (!next) process.exitCode = NOTHING_READY
    return
  }
  const wrong = [...rewordedDecisions(readBaseDesign(base), design), ...problems(issues, items, decisions)]
  const finished = finishedWork(readClosed(), decisions)
  if (argv.includes('--json')) return console.log(JSON.stringify({ tasks, problems: wrong, finished }, null, 2))
  for (const title of new Set(tasks.map((t) => t.milestone?.title ?? 'No milestone'))) {
    console.log(title)
    for (const t of tasks) if ((t.milestone?.title ?? 'No milestone') === title) console.log(describe(t))
  }
  if (finished.length) console.log(`Finished work to check\n  ${finished.join('\n  ')}`)
  console.log(wrong.length ? `Problems\n  ${wrong.join('\n  ')}` : 'No problems found')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2))
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
