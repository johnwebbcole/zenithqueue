/**
 * Settings that only `npm run publish:web` reads, from `.env.local`, which git ignores, or from the
 * environment, which wins. Their names don't start with VITE_, so that no other build picks them up.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseEnv } from 'node:util'

/**
 * @param {string[]} folders  project folders to look in, the first that has a value winning
 * @param {NodeJS.ProcessEnv} env
 * @returns {(name: string) => string}  the value of a setting, or '' without one
 */
export function settingsReader(folders, env) {
  const files = folders.map((folder) => join(folder, '.env.local')).filter((file) => existsSync(file))
  const sources = [env, ...files.map((file) => parseEnv(readFileSync(file, 'utf8')))]
  return (name) => sources.map((source) => source[name]?.trim()).find(Boolean) ?? ''
}
