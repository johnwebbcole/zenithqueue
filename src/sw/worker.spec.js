import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const source = readFileSync(fileURLToPath(new URL('./worker.js', import.meta.url)), 'utf8')
const SCOPE = 'https://example.test/app/'
const FILES = ['./', 'assets/index-1.js', 'manifest.webmanifest']

/**
 * Run the worker against stand-ins for the browser's caches and network.
 * @param {{ version?: string, stores?: Map<string, Map<string, string>>, missing?: string }} [options]
 */
function start({ version = 'v1', stores = new Map(), missing = '' } = {}) {
  /** @type {Record<string, (event: any) => void>} */
  const listeners = {}
  /** @type {string[]} */
  const fetched = []
  let skipped = false

  const caches = {
    /** @param {string} name */
    async open(name) {
      const store = stores.get(name) ?? new Map()
      stores.set(name, store)
      return {
        /** @param {Request[]} requests */
        async addAll(requests) {
          if (missing && requests.some((r) => r.url === SCOPE + missing)) throw new TypeError('Not found')
          for (const r of requests) store.set(r.url, `${version} ${r.cache} ${r.url}`)
        },
        /** @param {string} url */
        match: async (url) => store.get(url),
      }
    },
    keys: async () => [...stores.keys()],
    /** @param {string} name */
    delete: async (name) => stores.delete(name),
  }
  const self = {
    BUILD: { version, files: FILES },
    registration: { scope: SCOPE },
    /** @param {string} type @param {(event: any) => void} listener */
    addEventListener: (type, listener) => (listeners[type] = listener),
    skipWaiting: () => (skipped = true),
  }
  /** @param {{ url: string }} request */
  const fetch = async (request) => (fetched.push(request.url), 'from the network')
  new Function('self', 'caches', 'fetch', source)(self, caches, fetch)

  /** @param {'install' | 'activate'} type */
  async function run(type) {
    /** @type {Promise<unknown> | undefined} */
    let work
    listeners[type]?.({ waitUntil: (/** @type {Promise<unknown>} */ p) => (work = p) })
    await work
  }

  /**
   * @param {string} url
   * @param {{ mode?: string, method?: string }} [options]
   * @returns {Promise<unknown>} what the worker answers, or 'left alone'
   */
  async function get(url, { mode = 'cors', method = 'GET' } = {}) {
    /** @type {unknown} */
    let answer = 'left alone'
    listeners.fetch?.({
      request: { url, mode, method },
      respondWith: (/** @type {unknown} */ r) => (answer = r),
    })
    return await answer
  }

  return { stores, fetched, run, get, message: (/** @type {unknown} */ data) => listeners.message?.({ data }), skipped: () => skipped }
}

describe('saving', () => {
  it('saves every built file, past the browser’s own cache', async () => {
    const worker = start()
    await worker.run('install')
    expect([...(worker.stores.get('zenithqueue-v1')?.values() ?? [])]).toEqual(
      FILES.map((f) => `v1 reload ${new URL(f, SCOPE).href}`),
    )
  })

  it('fails as a whole when a file is missing, so the old version stays', async () => {
    const worker = start({ missing: 'assets/index-1.js' })
    await expect(worker.run('install')).rejects.toThrow()
  })

  it('removes only this app’s older copies when it takes over', async () => {
    const stores = new Map([
      ['zenithqueue-v0', new Map()],
      ['zenithqueue-v1', new Map()],
      ['previews', new Map()],
    ])
    await start({ stores }).run('activate')
    expect([...stores.keys()]).toEqual(['zenithqueue-v1', 'previews'])
  })

  it('takes over only when the page asks', async () => {
    const worker = start()
    await worker.run('install')
    worker.message(null)
    worker.message({ type: 'something else' })
    expect(worker.skipped()).toBe(false)
    worker.message({ type: 'SKIP_WAITING' })
    expect(worker.skipped()).toBe(true)
  })
})

describe('answering', () => {
  const saved = async () => {
    const worker = start()
    await worker.run('install')
    return worker
  }

  it.each([SCOPE, `${SCOPE}#tonight`, `${SCOPE}index.html`, `${SCOPE}?source=home#targets/m31`])(
    'opens %s from the saved page',
    async (url) => {
      const worker = await saved()
      expect(await worker.get(url, { mode: 'navigate' })).toBe(`v1 reload ${SCOPE}`)
      expect(worker.fetched).toEqual([])
    },
  )

  it('serves a saved file without the network', async () => {
    const worker = await saved()
    expect(await worker.get(`${SCOPE}assets/index-1.js`)).toBe(`v1 reload ${SCOPE}assets/index-1.js`)
    expect(worker.fetched).toEqual([])
  })

  it('goes to the network for a saved file the browser has thrown away', async () => {
    const worker = start()
    expect(await worker.get(`${SCOPE}assets/index-1.js`)).toBe('from the network')
  })

  it.each([
    [`${SCOPE}private/setup.json`, {}],
    [`${SCOPE}previews/m31.jpg`, {}],
    [`${SCOPE}private/yard.hzn`, { mode: 'navigate' }],
    ['https://elsewhere.test/assets/index-1.js', {}],
    ['https://api.open-meteo.com/v1/forecast?latitude=41.9&longitude=-87.6', {}],
    [`${SCOPE}assets/index-1.js`, { method: 'POST' }],
  ])('leaves %s alone and saves nothing from it', async (url, options) => {
    const worker = await saved()
    expect(await worker.get(url, options)).toBe('left alone')
    expect(worker.stores.get('zenithqueue-v1')?.size).toBe(FILES.length)
  })
})
