/**
 * What `npm run publish:web` needs to count visits: the measurement ID of the owner's Google
 * Analytics property. The build makes it public, but it comes from settings, so that a copy built
 * by someone else never reports to the owner.
 */
import { isMeasurementId } from '../src/core/pageView.js'
import { settingsReader } from './env-settings.mjs'

/**
 * @param {string[]} folders  project folders to look in, the first that has a value winning
 * @param {NodeJS.ProcessEnv} env
 * @returns {string | null}  null without one
 * @throws {Error} naming a setting that can't be used, and never its value
 */
export function readMeasurementId(folders, env) {
  const id = settingsReader(folders, env)('ZENITHQUEUE_GA_MEASUREMENT_ID')
  if (id && !isMeasurementId(id)) {
    throw new Error('ZENITHQUEUE_GA_MEASUREMENT_ID isn’t a measurement ID, such as G-XXXXXXXX. Copy it again from the web data stream.')
  }
  return id || null
}
