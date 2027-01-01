import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { buildCommit } from './scripts/build-commit.mjs'
import { creditsPlugin } from './scripts/credits-plugin.mjs'
import { offlinePlugin } from './scripts/offline-plugin.mjs'
import { previewPackPlugin } from './scripts/preview-pack-plugin.mjs'

const root = fileURLToPath(new URL('./', import.meta.url))
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

export default defineConfig(({ command }) => ({
  // The label in the header. A development run has no commit worth naming, and the recordings set
  // VITE_BUILD_COMMIT so that theirs doesn't change with every commit. Publishing sets
  // ZENITHQUEUE_VERSION to the version of the release it makes.
  define: {
    __APP_VERSION__: JSON.stringify(process.env.ZENITHQUEUE_VERSION || version),
    __APP_COMMIT__: JSON.stringify(process.env.VITE_BUILD_COMMIT || (command === 'build' ? buildCommit(root) : 'dev')),
  },
  // Only scripts/publish.mjs asks for source maps, and it removes them again. Hidden: no script names its map.
  build: { sourcemap: process.env.ZENITHQUEUE_SOURCE_MAPS === '1' ? 'hidden' : false },
  plugins: [svelte({ configFile: false }), offlinePlugin(), previewPackPlugin(), creditsPlugin()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { environment: 'node', include: ['src/**/*.spec.js', 'scripts/**/*.spec.mjs'] },
}))
