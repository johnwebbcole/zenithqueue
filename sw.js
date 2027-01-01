self.BUILD = {"version":"82ac4120521f","files":["assets/index-ClXV5nWi.css","assets/index-FTX4s4XP.js","assets/prod-cDcadjPf.js","assets/skylineWorker-BGhucWzh.js","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","icons/icon.svg","./","manifest.webmanifest"]}
/**
 * The service worker: saves the built app so it opens with no signal. It serves only the files the
 * build listed and saves nothing while running. scripts/offline-plugin.mjs puts that list, and a
 * version made from the files, above this code to make dist/sw.js.
 *
 * A new version saves its own copy and then waits. It takes over when the person chooses Reload, or
 * the next time the app starts with nothing else open, so it never changes the app mid-session.
 */

/**
 * The parts of a service worker's global scope used here. The DOM types don't describe them.
 * @typedef {{ waitUntil: (work: Promise<unknown>) => void }} LifecycleEvent
 * @typedef {{ request: Request, respondWith: (response: Promise<Response>) => void }} RequestEvent
 * @typedef {{
 *   BUILD: { version: string, files: string[] },
 *   registration: { scope: string },
 *   skipWaiting: () => Promise<void>,
 *   addEventListener: ((type: 'install' | 'activate', listener: (event: LifecycleEvent) => void) => void)
 *     & ((type: 'message', listener: (event: MessageEvent) => void) => void)
 *     & ((type: 'fetch', listener: (event: RequestEvent) => void) => void),
 * }} WorkerScope
 */

const worker = /** @type {WorkerScope} */ (/** @type {unknown} */ (self))
const PREFIX = 'zenithqueue-'
const CACHE = PREFIX + worker.BUILD.version
const { scope } = worker.registration
/** The app's one page. Every screen is a hash route on it. */
const page = new URL('./', scope).href
const saved = new Set(worker.BUILD.files.map((file) => new URL(file, scope).href))

/** All or nothing: if one file fails, this version is dropped and the old one carries on. */
async function save() {
  const cache = await caches.open(CACHE)
  await cache.addAll([...saved].map((url) => new Request(url, { cache: 'reload' })))
}

async function removeOld() {
  const names = await caches.keys()
  await Promise.all(
    names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name)),
  )
}

/**
 * @param {string} url
 * @param {Request} request
 * @returns {Promise<Response>} the saved copy, or the network's if the browser threw it away
 */
async function answer(url, request) {
  const cache = await caches.open(CACHE)
  // A server may vary on headers the page sends and the save didn't. The files are the same.
  return (await cache.match(url, { ignoreVary: true })) ?? fetch(request)
}

worker.addEventListener('install', (event) => event.waitUntil(save()))
worker.addEventListener('activate', (event) => event.waitUntil(removeOld()))

worker.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') worker.skipWaiting()
})

worker.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  url.hash = ''
  const address = url.origin + url.pathname
  const opensPage = request.mode === 'navigate' && (address === page || address === `${page}index.html`)
  const key = opensPage ? page : url.href
  if (saved.has(key)) event.respondWith(answer(key, request))
})
