import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import BackupSection from './BackupSection.svelte'

const noop = () => {}

const html = (/** @type {{ canExport: boolean, exported: string | null }} */ props) =>
  render(BackupSection, { props: { ...props, forecastOn: false, onexport: noop, onrestore: noop } }).body

test('cannot export with nothing saved, but can still restore', () => {
  const body = html({ canExport: false, exported: null })
  expect(body).toMatch(/<button[^>]*disabled[^>]*>Export settings/)
  expect(body).toContain('Restore from a file')
  expect(body).toContain('Nothing to export yet')
})

test('says what the file holds, and that there is no backup yet', () => {
  const body = html({ canExport: true, exported: null })
  expect(body).not.toMatch(/<button[^>]*disabled/)
  expect(body).toContain('site location and tree line')
  expect(body).toContain('Never backed up')
})

test('shows the date of the last backup', () => {
  expect(html({ canExport: true, exported: '2027-01-08T12:00:00.000Z' })).toContain('Last backup: Jan 8, 2027')
})
