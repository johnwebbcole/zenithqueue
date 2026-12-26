/** Keep the screen on, so the phone at the scope doesn't go dark between glances. */

/** @typedef {{ release: () => Promise<void> }} Lock */
/**
 * @typedef {object} Waker  the part of `navigator` used here
 * @property {{ request: (type: 'screen') => Promise<Lock> }} [wakeLock]  missing where unsupported
 */

/**
 * The browser drops the lock when the page is hidden, so it is asked for again each time the page
 * comes back. Where there is no lock, or it is refused, the screen sleeps as usual.
 * @param {Waker} [nav]
 * @param {EventTarget & { visibilityState: string }} [doc]
 * @returns {() => void} call to let the screen sleep again
 */
export function keepAwake(nav = navigator, doc = document) {
  /** @type {Lock | null} */
  let lock = null
  let stopped = false

  const release = (/** @type {Lock} */ held) => held.release().catch(() => {})
  async function ask() {
    if (stopped || doc.visibilityState !== 'visible') return
    try {
      const granted = await nav.wakeLock?.request('screen')
      if (!granted) return
      // It can arrive after the screen was left.
      if (stopped) await release(granted)
      else lock = granted
    } catch {
      // Refused, such as with the battery low.
    }
  }

  doc.addEventListener('visibilitychange', ask)
  ask()
  return () => {
    stopped = true
    doc.removeEventListener('visibilitychange', ask)
    if (lock) release(lock)
  }
}
