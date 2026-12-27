import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { creditsPlugin } from './scripts/credits-plugin.mjs'
import { offlinePlugin } from './scripts/offline-plugin.mjs'
import { previewPackPlugin } from './scripts/preview-pack-plugin.mjs'

export default defineConfig({
  plugins: [svelte({ configFile: false }), offlinePlugin(), previewPackPlugin(), creditsPlugin()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { environment: 'node', include: ['src/**/*.spec.js', 'scripts/**/*.spec.mjs'] },
})
