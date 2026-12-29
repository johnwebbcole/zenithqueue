/**
 * The GitHub release that goes with each version published: which version a commit gets, and what
 * its notes say. `publish.mjs` asks git and `gh`.
 */

/** A version, as `package.json` and the tags write it. A tag has a `v` before it. */
const VERSION = /^(\d+)\.(\d+)\.(\d+)$/
/**
 * Where GitHub would read an `@name` as a mention, and notify, or a `<name>` as a tag, and hide it.
 * A character that doesn't show, put after the sign, stops both, in code and out of it.
 */
const ACTIVE = /([@<])(?=[\w!?/-])/g

/** @typedef {{ name: string, commit: string }} Tag */
/** @typedef {{ version: string, released: boolean, previous: Tag | null }} Plan */

/**
 * @param {string} text
 * @returns {number[] | null} major, minor and patch
 */
function parts(text) {
  return VERSION.exec(text)?.slice(1).map(Number) ?? null
}

/**
 * @param {string} name  a tag's
 * @returns {number[] | null} null unless it is `v<major>.<minor>.<patch>`
 */
function tagParts(name) {
  return name.startsWith('v') ? parts(name.slice(1)) : null
}

/**
 * @param {Tag[]} tags  versions only
 * @returns {Tag | null} the highest, comparing as numbers
 */
function highest(tags) {
  const order = new Intl.Collator('en', { numeric: true })
  return tags.toSorted((a, b) => order.compare(a.name, b.name)).at(-1) ?? null
}

/**
 * @param {string} packageVersion  where the numbers start
 * @param {string[]} tags  every tag's name
 * @returns {string} one past the highest tag with the same major and minor, or `packageVersion`
 *   where that is higher still
 * @throws {Error} if `packageVersion` isn't `<major>.<minor>.<patch>`
 */
export function nextVersion(packageVersion, tags) {
  const start = parts(packageVersion)
  if (!start) throw new Error(`The version in package.json, "${packageVersion}", isn't <major>.<minor>.<patch>`)
  const [major, minor, patch] = /** @type {[number, number, number]} */ (start)
  const patches = tags.flatMap((name) => {
    const found = tagParts(name)
    return found && found[0] === major && found[1] === minor ? [/** @type {number} */ (found[2])] : []
  })
  return `${major}.${minor}.${Math.max(patch, ...patches.map((taken) => taken + 1))}`
}

/**
 * @param {{ packageVersion: string, source: string, tags: Tag[], released: string[] }} known
 *   `source` is the commit to publish, `tags` are GitHub's, and `released` names those with a release
 * @returns {Plan} the commit's version, whether it has its release already, and the release that
 *   the notes count from
 */
export function planRelease({ packageVersion, source, tags, released }) {
  const versions = tags.filter((tag) => tagParts(tag.name))
  const releases = versions.filter((tag) => released.includes(tag.name))
  const here = (/** @type {Tag[]} */ list) => highest(list.filter((tag) => tag.commit === source))
  const done = here(releases)
  // A tag on the commit that has no release is still the version it was given.
  const tag = done ?? here(versions)
  const version = tag?.name.slice(1) ?? nextVersion(packageVersion, tags.map(({ name }) => name))
  return { version, released: Boolean(done), previous: highest(releases.filter(({ name }) => name !== `v${version}`)) }
}

/**
 * Made from nothing but commit subjects already public on main.
 * @param {string[] | null} subjects  of the commits since the last release, newest first, or null
 *   when there is no release yet
 * @param {{ commit: string, url: string, readme: string }} context  the commit published, where it
 *   is live, and what to read for the first release
 * @returns {string} the notes, as Markdown
 */
export function releaseNotes(subjects, { commit, url, readme }) {
  const live = `Live at ${url}, built from ${commit}.`
  const changes =
    subjects === null
      ? `This is the first release. The [README](${readme}) says what the app does.`
      : subjects.map((subject) => `- ${subject.replace(ACTIVE, '$1\u200b')}`).join('\n') ||
        'No commits since the last release.'
  return `${live}\n\n${changes}\n`
}
