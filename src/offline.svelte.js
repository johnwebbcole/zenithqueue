/** Register the service worker that lets the app open with no signal, and report on it. */
import { applyUpdate, watchForUpdate } from './core/offline.js'

/** `ready` once everything is saved on this device, `update` once a newer version is waiting. */
export const offline = $state({ ready: false, update: false })

/** @type {ServiceWorkerRegistration | undefined} */
let registration

/**
 * Does nothing where there is no service worker, such as over plain HTTP, or inside the Tauri
 * apps, which carry their own files.
 * @returns {Promise<void>}
 */
export async function startOffline() {
  if (!('serviceWorker' in navigator) || '__TAURI_INTERNALS__' in window) return
  // Resolves only when a version is active, and a version is active only with every file saved.
  navigator.serviceWorker.ready.then(() => (offline.ready = true))
  try {
    registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
  } catch {
    return
  }
  // Browser automation can block registration, which leaves nothing to watch.
  if (!registration) return
  watchForUpdate(registration, () => (offline.update = true))
  // The browser looks for a new version when the page loads. An app left open on the home screen
  // may not load again for days, so also look each time it comes back into view.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registration?.update().catch(() => {})
  })
}

/** @returns {void} */
export function reloadToUpdate() {
  if (registration) applyUpdate(registration, () => location.reload())
}
