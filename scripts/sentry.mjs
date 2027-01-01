/**
 * What `npm run publish:web` needs for error reports: where they go, and the source maps that let
 * Sentry show a trace in the source's own words. The maps go to Sentry and are never published.
 *
 * The token is a secret. Nothing here prints it or puts it in a message.
 */
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { basename, join, relative, sep } from 'node:path'
import { parseEnv } from 'node:util'

/** The Sentry project, unless SENTRY_PROJECT names another. */
const PROJECT = 'zenithqueue'
/** How long Sentry gets to answer, in ms. */
const WAIT = 60_000

/** @typedef {{ token: string, organization: string, project: string, api: string }} Upload */
/**
 * @typedef {object} SentrySettings
 * @property {string | null} dsn  where the app sends its reports, which the build makes public
 * @property {Upload | null} upload  null without a token
 */
/** @typedef {(url: string, init: RequestInit) => Promise<Response>} Send */

/**
 * The organization an organization token belongs to. Sentry writes it in the token's middle part.
 * @param {string} token
 * @returns {string | undefined}
 */
function organizationOf(token) {
  try {
    const { org } = JSON.parse(Buffer.from(token.split('_')[1] ?? '', 'base64').toString('utf8'))
    return typeof org === 'string' ? org : undefined
  } catch {
    return undefined
  }
}

/**
 * Read the settings from `.env.local`, which git ignores, or from the environment, which wins. The
 * names don't start with VITE_, so that no other build picks them up.
 * @param {string[]} folders  project folders to look in, the first that has a value winning
 * @param {NodeJS.ProcessEnv} env
 * @returns {SentrySettings}
 * @throws {Error} naming a setting that can't be used, and never its value
 */
export function readSentrySettings(folders, env) {
  const files = folders.map((folder) => join(folder, '.env.local')).filter((file) => existsSync(file))
  const sources = [env, ...files.map((file) => parseEnv(readFileSync(file, 'utf8')))]
  /** @param {string} name */
  const setting = (name) => sources.map((source) => source[name]?.trim()).find(Boolean) ?? ''

  const dsn = setting('ZENITHQUEUE_SENTRY_DSN')
  if (!dsn) return { dsn: null, upload: null }
  const host = /^https:\/\/[0-9a-z]+@([\w.-]+)\/\d+$/i.exec(dsn)?.[1]
  if (!host) throw new Error('ZENITHQUEUE_SENTRY_DSN isn’t a Sentry DSN. Copy it again from the project’s Client Keys.')

  const token = setting('SENTRY_AUTH_TOKEN')
  if (!token) return { dsn, upload: null }
  const organization = setting('SENTRY_ORG') || organizationOf(token)
  if (!organization) {
    throw new Error('SENTRY_AUTH_TOKEN doesn’t say which organization it is for. Use an organization token, or set SENTRY_ORG.')
  }
  // Reports go to a host of their own, and the files to the one for the same region.
  const api = `https://${host.replace(/^o\d+\.ingest\./, '')}`
  return { dsn, upload: { token, organization, project: setting('SENTRY_PROJECT') || PROJECT, api } }
}

/**
 * @param {string} dist
 * @returns {string[]} the source maps in it, by full path
 */
function mapsIn(dist) {
  return readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.name.endsWith('.map'))
    .map((entry) => join(entry.parentPath, entry.name))
}

/**
 * Send each script that has a source map, and its map, to Sentry as files of a release.
 * @param {string} dist  a build
 * @param {string} release  the name the app gives in its reports
 * @param {Upload} upload
 * @param {Send} [send]  `fetch`
 * @returns {Promise<number>} how many scripts
 * @throws {Error} with Sentry's status, and nothing that was sent
 */
export async function uploadMaps(dist, release, { token, organization, project, api }, send = fetch) {
  const releases = `${api}/api/0/organizations/${encodeURIComponent(organization)}/releases/`
  /** @param {string} url @param {RequestInit} init @param {number[]} [fine]  statuses that aren't a failure */
  const post = async (url, init, fine = []) => {
    const headers = { ...init.headers, Authorization: `Bearer ${token}` }
    const response = await send(url, { ...init, method: 'POST', headers, signal: AbortSignal.timeout(WAIT) })
    if (!response.ok && !fine.includes(response.status)) throw new Error(`Sentry answered ${response.status}`)
  }

  const maps = mapsIn(dist)
  if (!maps.length) throw new Error('The build made no source maps')
  // One that exists is answered with a success too.
  await post(releases, {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ version: release, projects: [project] }),
  })
  const files = maps.flatMap((map) => {
    const script = map.replace(/\.map$/, '')
    // The script doesn't name its map, so a header does.
    return [{ path: script, header: `Sourcemap:${basename(map)}` }, { path: map, header: null }]
  })
  await Promise.all(
    files.map(({ path, header }) => {
      const body = new FormData()
      body.set('file', new Blob([readFileSync(path)]), basename(path))
      // ~ stands for any host.
      body.set('name', `~/${relative(dist, path).split(sep).join('/')}`)
      if (header) body.set('header', header)
      // 409: it is there already, from publishing the same commit before.
      return post(`${releases}${encodeURIComponent(release)}/files/`, { body }, [409])
    }),
  )
  return maps.length
}

/**
 * Take the source maps out of a build.
 * @param {string} dist
 * @param {(path: string) => void} [remove]
 * @returns {void}
 * @throws {Error} if one is left, since a map holds the whole source
 */
export function removeMaps(dist, remove = (path) => rmSync(path)) {
  for (const map of mapsIn(dist)) remove(map)
  const left = mapsIn(dist)
  if (left.length) throw new Error(`The build still holds ${left.length} source maps, such as ${relative(dist, left[0] ?? '')}`)
}
