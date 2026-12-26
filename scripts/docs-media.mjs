/** Checks that the pictures in the docs exist, are used, and match the specs that recorded them. */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, posix } from 'node:path'

/** @typedef {Record<string, { spec: string, specHash: string, bytes: number, seconds: number }>} Manifest  by GIF file name */

/**
 * @param {string} path
 * @returns {string}
 */
export function hashFile(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

/**
 * @param {string} root the project folder
 * @returns {string[]} what is wrong, empty when nothing is
 */
export function docsMediaProblems(root) {
  const list = (/** @type {string} */ dir, /** @type {string} */ ending) =>
    existsSync(join(root, dir))
      ? readdirSync(join(root, dir)).filter((file) => file.endsWith(ending)).map((file) => posix.join(dir, file))
      : []
  const manifestFile = join(root, 'docs/media/manifest.json')
  /** @type {Manifest} */
  const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : {}
  /** @type {string[]} */
  const problems = []
  const used = new Set()

  for (const page of ['README.md', ...list('docs', '.md')]) {
    const text = readFileSync(join(root, page), 'utf8')
    for (const [, picture, words = '', link = ''] of text.matchAll(/(!?)\[([^\]]*)\]\(([^)\s]+)\)/g)) {
      if (/^([a-z]+:|#)/i.test(link)) continue
      const target = posix.join(posix.dirname(page), link.replace(/#.*$/, ''))
      if (!existsSync(join(root, target))) problems.push(`${page} links to ${target}, which doesn't exist`)
      if (!picture) continue
      used.add(target)
      if (!words.trim()) problems.push(`${page} shows ${target} without alt text`)
    }
  }

  for (const gif of list('docs/media', '.gif')) {
    if (!used.has(gif)) problems.push(`${gif} is on no page: show it, or delete it and its recording`)
    const entry = manifest[posix.basename(gif)]
    if (!entry) problems.push(`${gif} has no recording: make it with npm run docs:media`)
    else if (!existsSync(join(root, entry.spec))) problems.push(`${gif} came from ${entry.spec}, which is gone`)
    else if (hashFile(join(root, entry.spec)) !== entry.specHash)
      problems.push(`${gif} is out of date, because ${entry.spec} changed: run npm run docs:media`)
  }
  return problems
}
