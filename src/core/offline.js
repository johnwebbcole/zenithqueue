/**
 * Following the service worker's versions. Takes the registration as an argument, so it needs no
 * browser to test.
 */

/**
 * @typedef {EventTarget & { state: string, postMessage: (message: unknown) => void }} Version
 * @typedef {EventTarget & {
 *   installing: Version | null,
 *   waiting: Version | null,
 *   active: unknown,
 * }} Registration
 */

/**
 * Call `onupdate` once a newer version is saved and waiting. The first version saved is not an update.
 * @param {Registration} registration
 * @param {() => void} onupdate
 * @returns {void}
 */
export function watchForUpdate(registration, onupdate) {
  const follow = () => {
    const version = registration.installing
    version?.addEventListener('statechange', () => {
      if (version.state === 'installed' && registration.active) onupdate()
    })
  }
  if (registration.waiting && registration.active) onupdate()
  follow()
  registration.addEventListener('updatefound', follow)
}

/**
 * Let the waiting version take over, then reload into it.
 * @param {Registration} registration
 * @param {() => void} reload
 * @returns {void}
 */
export function applyUpdate(registration, reload) {
  const { waiting } = registration
  // Already taken over, such as after Reload in another tab.
  if (!waiting) return reload()
  waiting.addEventListener('statechange', () => {
    if (waiting.state === 'activated') reload()
  })
  waiting.postMessage({ type: 'SKIP_WAITING' })
}
