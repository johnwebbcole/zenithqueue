import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { readSentrySettings, removeMaps, uploadMaps } from './sentry.mjs'

// Every address and token here is made up, and nothing reaches the network.
const DSN = 'https://0123456789abcdef@o1.ingest.us.sentry.example/2'
const TOKEN = `sntrys_${Buffer.from(JSON.stringify({ org: 'some-org' })).toString('base64')}_made-up`
const UPLOAD = { token: TOKEN, organization: 'some-org', project: 'zenithqueue', api: 'https://us.sentry.example' }
const RELEASE = 'zenithqueue@0.1.7+a1b2c3d'

/** @type {string} */
let dir
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sentry-spec-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

/** @param {string} content @param {string} [folder] */
function settingsFile(content, folder = '.') {
  mkdirSync(join(dir, folder), { recursive: true })
  writeFileSync(join(dir, folder, '.env.local'), content)
}

describe('readSentrySettings', () => {
  test('there are none without a file, or without a DSN in it', () => {
    expect(readSentrySettings([dir], {})).toEqual({ dsn: null, upload: null })
    settingsFile(`SENTRY_AUTH_TOKEN=${TOKEN}\n`)
    expect(readSentrySettings([dir], {})).toEqual({ dsn: null, upload: null })
  })

  test('a DSN alone sends reports, with no source maps', () => {
    settingsFile(`# mine\nZENITHQUEUE_SENTRY_DSN="${DSN}"\n`)
    expect(readSentrySettings([dir], {})).toEqual({ dsn: DSN, upload: null })
  })

  test('an organization token says whose it is, and the DSN which region', () => {
    settingsFile(`ZENITHQUEUE_SENTRY_DSN=${DSN}\nSENTRY_AUTH_TOKEN=${TOKEN}\n`)
    expect(readSentrySettings([dir], {})).toEqual({ dsn: DSN, upload: UPLOAD })
  })

  test('the organization and project can be named instead', () => {
    settingsFile(`ZENITHQUEUE_SENTRY_DSN=${DSN}\nSENTRY_AUTH_TOKEN=made-up\nSENTRY_ORG=another\nSENTRY_PROJECT=app\n`)
    expect(readSentrySettings([dir], {}).upload).toEqual({ ...UPLOAD, token: 'made-up', organization: 'another', project: 'app' })
  })

  test('the environment wins over the file, and the first folder over the next', () => {
    settingsFile(`ZENITHQUEUE_SENTRY_DSN=${DSN.replace('/2', '/3')}\n`, 'a')
    settingsFile(`ZENITHQUEUE_SENTRY_DSN=${DSN.replace('/2', '/4')}\n`, 'b')
    const folders = [join(dir, 'a'), join(dir, 'b')]
    expect(readSentrySettings(folders, {}).dsn).toBe(DSN.replace('/2', '/3'))
    expect(readSentrySettings(folders, { ZENITHQUEUE_SENTRY_DSN: DSN }).dsn).toBe(DSN)
  })

  test.each([
    ['a DSN that isn’t one', { ZENITHQUEUE_SENTRY_DSN: 'https://secret.example/2' }, /ZENITHQUEUE_SENTRY_DSN isn’t/],
    ['a token that names no organization', { ZENITHQUEUE_SENTRY_DSN: DSN, SENTRY_AUTH_TOKEN: 'secret' }, /SENTRY_ORG/],
  ])('stops on %s, without showing it', (_, env, message) => {
    const read = () => readSentrySettings([dir], env)
    expect(read).toThrow(message)
    expect(read).not.toThrow(/secret/)
  })
})

/** A build with two scripts that have maps. */
function build() {
  mkdirSync(join(dir, 'assets'))
  for (const name of ['index.html', 'assets/index-x.js', 'assets/index-x.js.map', 'assets/sdk-y.js', 'assets/sdk-y.js.map']) {
    writeFileSync(join(dir, name), `content of ${name}`)
  }
}

describe('uploadMaps', () => {
  /** @param {(url: string) => number} status */
  function sentry(status = () => 201) {
    /** @type {{ url: string, init: RequestInit }[]} */
    const requests = []
    const send = async (/** @type {string} */ url, /** @type {RequestInit} */ init) => {
      requests.push({ url, init })
      return new Response('{}', { status: status(url) })
    }
    return { requests, send }
  }

  test('makes the release, then sends each script and its map under the path it is served at', async () => {
    build()
    const { requests, send } = sentry()
    expect(await uploadMaps(dir, RELEASE, UPLOAD, send)).toBe(2)

    const releases = 'https://us.sentry.example/api/0/organizations/some-org/releases/'
    expect(requests[0]?.url).toBe(releases)
    expect(JSON.parse(String(requests[0]?.init.body))).toEqual({ version: RELEASE, projects: ['zenithqueue'] })
    expect(requests.every(({ init }) => init.method === 'POST' && new Headers(init.headers).get('Authorization') === `Bearer ${TOKEN}`)).toBe(true)

    const files = await Promise.all(
      requests.slice(1).map(async ({ url, init }) => {
        expect(url).toBe(`${releases}zenithqueue%400.1.7%2Ba1b2c3d/files/`)
        const form = /** @type {FormData} */ (init.body)
        return [form.get('name'), form.get('header'), await /** @type {File} */ (form.get('file')).text()]
      }),
    )
    expect(files).toEqual([
      ['~/assets/index-x.js', 'Sourcemap:index-x.js.map', 'content of assets/index-x.js'],
      ['~/assets/index-x.js.map', null, 'content of assets/index-x.js.map'],
      ['~/assets/sdk-y.js', 'Sourcemap:sdk-y.js.map', 'content of assets/sdk-y.js'],
      ['~/assets/sdk-y.js.map', null, 'content of assets/sdk-y.js.map'],
    ])
  })

  test('files sent before, for the same commit, are fine', async () => {
    build()
    expect(await uploadMaps(dir, RELEASE, UPLOAD, sentry((url) => (url.endsWith('/files/') ? 409 : 208)).send)).toBe(2)
  })

  test('a refusal is an error, which doesn’t hold the token', async () => {
    build()
    const refused = uploadMaps(dir, RELEASE, UPLOAD, sentry(() => 401).send)
    await expect(refused).rejects.toThrow('Sentry answered 401')
    await expect(refused).rejects.not.toThrow(TOKEN)
  })

  test('a build with no maps is an error, and nothing is sent', async () => {
    const { requests, send } = sentry()
    await expect(uploadMaps(dir, RELEASE, UPLOAD, send)).rejects.toThrow('no source maps')
    expect(requests).toEqual([])
  })
})

describe('removeMaps', () => {
  test('takes every map out, and nothing else', () => {
    build()
    writeFileSync(join(dir, 'sw.js.map'), '')
    removeMaps(dir)
    expect(existsSync(join(dir, 'sw.js.map'))).toBe(false)
    expect(existsSync(join(dir, 'assets/index-x.js.map'))).toBe(false)
    expect(existsSync(join(dir, 'assets/index-x.js'))).toBe(true)
  })

  test('a map left over stops the publish', () => {
    build()
    expect(() => removeMaps(dir, () => {})).toThrow(/still holds 2 source maps/)
  })
})
