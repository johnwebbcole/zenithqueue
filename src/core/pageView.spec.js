import { describe, expect, test } from 'vitest'
import { COLLECT_ADDRESS, isMeasurementId, pageViewAddress } from './pageView.js'

// The ID, the addresses and the numbers here are made up.
const view = {
  measurementId: 'G-MADEUP0001',
  page: { origin: 'https://zenithqueue.example', pathname: '/' },
  referrer: '',
  language: 'en-US',
  screen: { width: 390, height: 844 },
  random: 0.5,
  now: 1_800_000_000_123,
}

/** @param {Partial<Parameters<typeof pageViewAddress>[0]>} [changes] */
const fields = (changes) => Object.fromEntries(new URL(pageViewAddress({ ...view, ...changes }) ?? '').searchParams)

/** What is sent when there is no referring site, and no more. */
const SENT = {
  v: '2',
  tid: 'G-MADEUP0001',
  cid: '1073741824.1800000000',
  sid: '1800000000',
  sct: '1',
  _ss: '1',
  _fv: '1',
  _nsi: '1',
  npa: '1',
  en: 'page_view',
  dl: 'https://zenithqueue.example/',
  ul: 'en-us',
  sr: '390x844',
}

test('a page view holds these fields and no others', () => {
  expect(pageViewAddress(view)?.startsWith(`${COLLECT_ADDRESS}?`)).toBe(true)
  expect(fields()).toEqual(SENT)
})

test('the hash and the query of the page are left out', () => {
  const page = new URL('https://zenithqueue.example/app/?tz=America/Chicago#targets/m42?date=2027-01-05&scope=f4')
  const address = pageViewAddress({ ...view, page }) ?? ''
  expect(fields({ page }).dl).toBe('https://zenithqueue.example/app/')
  expect(decodeURIComponent(address)).not.toMatch(/targets|m42|2027-01-05|scope|Chicago|tz=|#/)
})

describe('the referring page', () => {
  test('is sent as another site’s origin only', () => {
    const referrer = 'https://forum.example:8443/u/someone/post?q=my+yard#reply'
    expect(fields({ referrer })).toEqual({ ...SENT, dr: 'https://forum.example:8443/' })
  })

  test.each([
    ['none', ''],
    ['the app’s own', 'https://zenithqueue.example/#tonight'],
    ['an app’s, which isn’t a web address', 'android-app://com.example.mail/'],
    ['not an address', 'https://'],
  ])('is left out when it is %s', (_, referrer) => {
    expect(fields({ referrer })).toEqual(SENT)
  })
})

test('a language or a screen the browser doesn’t give is left out', () => {
  const { ul: _, sr: __, ...rest } = SENT
  expect(fields({ language: undefined, screen: undefined })).toEqual(rest)
})

test('the visitor number follows the random one it is given', () => {
  expect(fields({ random: 0 }).cid).toBe('0.1800000000')
  expect(fields({ random: 0.25 }).cid).toBe('536870912.1800000000')
})

test.each(['', 'G-', 'G-abc12345', 'UA-12345-1', 'GTM-ABC1234', 'G-MADEUP0001&en=purchase', ' G-MADEUP0001', 'G-XX'])(
  'there is no address for the ID “%s”',
  (measurementId) => {
    expect(isMeasurementId(measurementId)).toBe(false)
    expect(pageViewAddress({ ...view, measurementId })).toBeNull()
  },
)
