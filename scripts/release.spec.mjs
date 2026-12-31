import { describe, expect, test } from 'vitest'
import { nextVersion, planRelease, releaseNotes } from './release.mjs'

describe('nextVersion', () => {
  test.each([
    ['0.1.0', [], '0.1.0'],
    ['0.1.0', ['v0.1.0'], '0.1.1'],
    ['0.1.0', ['v0.1.9', 'v0.1.10'], '0.1.11'],
    ['0.1.0', ['v0.1.10', 'v0.1.9'], '0.1.11'],
    ['0.2.0', ['v0.1.0', 'v0.1.7'], '0.2.0'],
    ['1.1.0', ['v0.1.7', 'v2.1.3'], '1.1.0'],
    ['0.1.5', ['v0.1.1'], '0.1.5'],
    ['0.1.0', ['latest', '0.1.0', 'v0.1', 'v0.1.0-beta', 'v0.1.0.1', 'xv0.1.4'], '0.1.0'],
  ])('after %s with %j comes %s', (packageVersion, tags, next) => {
    expect(nextVersion(packageVersion, tags)).toBe(next)
  })
  test.each(['0.1', '0.1.0-beta', ''])('refuses a package version of "%s"', (version) => {
    expect(() => nextVersion(version, [])).toThrow(/package\.json/)
  })
})

describe('releaseNotes', () => {
  const context = { commit: 'a'.repeat(40), url: 'https://example.test', readme: 'https://example.test/readme' }
  const bullets = (/** @type {string} */ notes) => notes.split('\n').filter((line) => line.startsWith('- '))

  test('says what it was built from and for, without saying it is live, then a bullet for each subject in the order given', () => {
    const notes = releaseNotes(['Newest (#2) (#4)', 'Oldest (#1) (#3)'], context)
    expect(notes.split('\n')[0]).toContain(context.url)
    expect(notes.split('\n')[0]).toContain(context.commit)
    expect(notes).not.toMatch(/live|published/i)
    expect(bullets(notes)).toEqual(['- Newest (#2) (#4)', '- Oldest (#1) (#3)'])
  })
  test('leaves backticks, quotes and shell syntax as they are', () => {
    const subject = 'Say `npm test` isn\'t "done" until $(exit 1) && ${HOME} <= 2 \\ passes'
    expect(bullets(releaseNotes([subject], context))).toEqual([`- ${subject}`])
  })
  test.each([
    ['a person', 'Thank @someone for it'],
    ['a team', '@org/team asked'],
    ['inside backticks', 'Update `@types/node`'],
  ])('mentions nobody: %s', (_, subject) => {
    const [line = ''] = bullets(releaseNotes([subject], context))
    expect(line).not.toMatch(/@[\w-]/)
    // Only a character that doesn't show is added.
    expect(line.replaceAll('\u200b', '')).toBe(`- ${subject}`)
  })
  test('keeps a tag in a subject from being read as one', () => {
    const [line = ''] = bullets(releaseNotes(['Replace <select> and </details>'], context))
    expect(line).not.toMatch(/<[a-z/]/)
    expect(line.replaceAll('\u200b', '')).toBe('- Replace <select> and </details>')
  })
  test('names the first release, and links to the README in place of the history', () => {
    const notes = releaseNotes(null, context)
    expect(notes).toMatch(/first release/i)
    expect(notes).toContain(context.readme)
    expect(bullets(notes)).toEqual([])
  })
  test('says so when there are no commits since the last', () => {
    const notes = releaseNotes([], context)
    expect(notes).toMatch(/no commits since the last release/i)
    expect(bullets(notes)).toEqual([])
  })
})

describe('planRelease', () => {
  const source = 's'
  const plan = (/** @type {[string, string][]} */ tags, released = tags.map(([name]) => name)) =>
    planRelease({ packageVersion: '0.1.0', source, tags: tags.map(([name, commit]) => ({ name, commit })), released })

  test('starts at the package version, with nothing before it', () => {
    expect(plan([])).toEqual({ version: '0.1.0', released: false, previous: null })
  })
  test('counts on from the last release', () => {
    expect(plan([['v0.1.9', 'a'], ['v0.1.10', 'b']])).toEqual({
      version: '0.1.11',
      released: false,
      previous: { name: 'v0.1.10', commit: 'b' },
    })
  })
  test('keeps the version of a commit that has a release', () => {
    expect(plan([['v0.1.0', source], ['v0.1.1', 'b']])).toMatchObject({ version: '0.1.0', released: true })
  })
  test('gives a tagged commit without a release that tag’s version', () => {
    expect(plan([['v0.1.0', 'a'], ['v0.1.1', source]], ['v0.1.0'])).toEqual({
      version: '0.1.1',
      released: false,
      previous: { name: 'v0.1.0', commit: 'a' },
    })
  })
  test('does not reuse a tag without a release, or list commits from it', () => {
    expect(plan([['v0.1.0', 'a'], ['v0.1.1', 'b']], ['v0.1.0'])).toEqual({
      version: '0.1.2',
      released: false,
      previous: { name: 'v0.1.0', commit: 'a' },
    })
  })
  test('ignores releases that are not versions', () => {
    expect(plan([['pictures', source]])).toEqual({ version: '0.1.0', released: false, previous: null })
  })
})
