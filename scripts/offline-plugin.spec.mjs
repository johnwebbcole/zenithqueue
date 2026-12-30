import { describe, expect, it } from 'vitest'
import { buildWorker } from './offline-plugin.mjs'

/** @param {string} script */
const build = (script) => /** @type {{ version: string, files: string[] }} */ (
  new Function('self', `${script}\nreturn self.BUILD`)({})
)

const files = [
  { name: 'index.html', content: '<p>one</p>' },
  { name: 'assets/index-1.js', content: 'one()' },
  { name: 'icons/icon.png', content: new Uint8Array([1, 2, 3]) },
]

describe('buildWorker', () => {
  it('lists every file, with the page under its folder address', () => {
    expect(build(buildWorker(files, '')).files).toEqual(['assets/index-1.js', 'icons/icon.png', './'])
  })

  it('leaves out source maps and hidden files', () => {
    const extra = [...files, { name: 'assets/index-1.js.map', content: '' }, { name: 'icons/.DS_Store', content: '' }]
    expect(build(buildWorker(extra, '')).files).toEqual(['assets/index-1.js', 'icons/icon.png', './'])
  })

  it.each(['private/setup.json', 'yard.hzn', 'icons/Yard.HZN', 'settings.zenithqueue.json', 'zenithqueue-trace-2027-06-01-1.mp4'])(
    'refuses to build with %s in the app',
    (name) => {
      expect(() => buildWorker([...files, { name, content: '' }], '')).toThrow(name)
    },
  )

  it('keeps the version when nothing changed, whatever the order', () => {
    expect(build(buildWorker(files, '// a')).version).toBe(build(buildWorker(files.toReversed(), '// a')).version)
  })

  it('changes the version when a file, a name or the worker itself changes', () => {
    const [page, ...rest] = files
    const versions = [
      buildWorker(files, '// a'),
      buildWorker([{ name: 'index.html', content: '<p>two</p>' }, ...rest], '// a'),
      buildWorker([...(page ? [page] : []), ...rest.map((f) => ({ ...f, name: `x/${f.name}` }))], '// a'),
      buildWorker(files, '// b'),
    ].map((script) => build(script).version)
    expect(new Set(versions).size).toBe(4)
  })
})
