/**
 * Starts error reports when it is imported. main.js imports it before anything else, so that an
 * error while the rest of the app loads is heard too.
 *
 * Only scripts/publish.mjs sets VITE_SENTRY_DSN. In any other build, such as a fork's or a native
 * app's, this condition is false when it is built, so the SDK isn't in the files and nothing is sent.
 */
import { releaseName } from './core/errorReport.js'
import { startErrorReporting } from './errorReporting.js'

if (import.meta.env.VITE_SENTRY_DSN) {
  startErrorReporting({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    release: releaseName(__APP_VERSION__, __APP_COMMIT__),
    environment: import.meta.env.MODE,
    visit: { production: import.meta.env.PROD, location, navigator },
    userAgent: navigator.userAgent,
    page: window,
  })
}
