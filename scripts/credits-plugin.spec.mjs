import { expect, test } from 'vitest'
import { packagesIn, uncreditedPackages } from './credits-plugin.mjs'

test('names each package the built modules come from, once', () => {
  const ids = [
    '/repo/src/App.svelte',
    '/repo/node_modules/svelte/src/index.js',
    '/repo/node_modules/svelte/src/internal/client/runtime.js',
    '/repo/node_modules/@scope/name/index.js',
    '/repo/node_modules/outer/node_modules/inner/index.js',
    '\0vite/modulepreload-polyfill.js',
    '\0rolldown/runtime.js',
  ]
  expect(packagesIn(ids)).toEqual(['@scope/name', 'inner', 'rolldown', 'svelte', 'vite'])
})

test('reports a package built in with no credit', () => {
  expect(uncreditedPackages(['/repo/node_modules/svelte/a.js', '/repo/node_modules/left-pad/a.js'])).toEqual([
    'left-pad',
  ])
})

test('a package that comes with a credited one is covered by its credit', () => {
  expect(uncreditedPackages(['/repo/node_modules/@sentry/core/a.js', '/repo/node_modules/@sentry/other/a.js'])).toEqual([
    '@sentry/other',
  ])
})
