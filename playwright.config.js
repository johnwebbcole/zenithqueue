import { defineConfig } from '@playwright/test'

const PORT = 4174

/**
 * Records the movies in the docs (`npm run docs:media`). These are recordings, not tests of the app.
 * They run against the production build, which never loads the personal data in private/.
 */
export default defineConfig({
  testDir: './e2e/docs',
  testMatch: '*.docs.js',
  outputDir: '.docs-movies/failures',
  globalSetup: './e2e/docs/clean.js',
  timeout: 60_000,
  fullyParallel: true,
  reporter: 'list',
  use: {
    browserName: 'chromium',
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 960, height: 600 },
    colorScheme: 'dark',
    locale: 'en-US',
    timezoneId: 'America/Chicago',
    // The saved-for-offline line appears when saving finishes, so a recording would differ run to run.
    serviceWorkers: 'block',
  },
  webServer: {
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    // A fixed label in the header, so that a recording doesn't differ from one commit to the next.
    env: { VITE_BUILD_COMMIT: 'dev' },
    // A server someone else started might be the dev server, which shows a real tree line.
    reuseExistingServer: false,
  },
})
