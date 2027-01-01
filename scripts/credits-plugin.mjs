/**
 * Stop a build that would ship a package the credits page doesn't name (D-35). credits.spec.js covers
 * what package.json lists, and this covers whatever really ends up in the files.
 */
import { CREDITS } from '../src/data/credits.js'

/**
 * @param {string[]} ids  the modules in a build
 * @returns {string[]} the packages they come from, each once, in order of name
 */
export function packagesIn(ids) {
  const names = ids.flatMap((id) => {
    // The bundler and its own helpers have ids like "\0vite/…" rather than a path.
    const virtual = /^\0(vite|rolldown)\//.exec(id)
    if (virtual) return [virtual[1] ?? '']
    const path = id.split('node_modules/')
    if (path.length < 2) return []
    const [first = '', second = ''] = (path.at(-1) ?? '').split('/')
    return [first.startsWith('@') ? `${first}/${second}` : first]
  })
  return [...new Set(names)].sort()
}

/**
 * @param {string[]} ids  the modules in a build
 * @returns {string[]} the packages with no credit
 */
export function uncreditedPackages(ids) {
  return packagesIn(ids).filter((name) => !CREDITS.some(({ package: main, parts }) => main === name || parts?.includes(name)))
}

/** @returns {import('vite').Plugin} */
export function creditsPlugin() {
  return {
    name: 'zenithqueue-credits',
    apply: 'build',
    generateBundle(_, bundle) {
      // A module shaken out completely renders nothing, and ships nothing.
      const shipped = Object.values(bundle).flatMap((output) =>
        output.type === 'chunk'
          ? Object.entries(output.modules)
              .filter(([, module]) => module.renderedLength > 0)
              .map(([id]) => id)
          : [],
      )
      const missing = uncreditedPackages(shipped)
      if (missing.length) this.error(`Add a credit to src/data/credits.js for ${missing.join(', ')}`)
    },
  }
}
