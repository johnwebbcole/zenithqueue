/**
 * Counts the visit when it is imported, which main.js does as the app starts.
 *
 * Only scripts/publish.mjs sets VITE_GA_MEASUREMENT_ID. In any other build, such as a fork's or a
 * native app's, this condition is false when it is built, so none of it is in the files and nothing
 * is sent.
 */
import { countVisit } from './analytics.js'

if (import.meta.env.VITE_GA_MEASUREMENT_ID) {
  countVisit({
    measurementId: import.meta.env.VITE_GA_MEASUREMENT_ID,
    production: import.meta.env.PROD,
    page: window,
  })
}
