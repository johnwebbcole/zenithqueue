/** How the running build is named in the header. */

/** What stands for the commit where there is none: a development run, or a build without git. */
const NONE = 'dev'

/**
 * @param {string} version  package.json's
 * @param {string} commit  the short commit, `dev` or '' where there is none
 * @returns {string} such as `v0.1.0 · a1b2c3d`
 */
export function versionLabel(version, commit) {
  return `v${version} · ${commit || NONE}`
}

/**
 * @param {string} version
 * @param {string} commit
 * @returns {string} the label as a screen reader says it
 */
export function versionSpoken(version, commit) {
  return `Version ${version}, ${commit && commit !== NONE ? `build ${commit}` : 'development build'}`
}
