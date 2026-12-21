import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './scripts/browser',
  testMatch: ['resume.spec.mjs', 'accessibility.spec.mjs'],
  outputDir: 'test-results',
  snapshotPathTemplate: process.env.BROWSER_PROBE === 'missing'
    ? '{testDir}/missing-probe-baselines/{projectName}/{arg}{ext}'
    : '{testDir}/baselines/{projectName}/{arg}{ext}',
  // Missing images and changed images are failures, including outside CI.
  updateSnapshots: 'none',
  forbidOnly: true,
  retries: 0,
  workers: 1,
  timeout: 30_000,
  expect: {
    timeout: 5_000,
    toHaveScreenshot: { animations: 'disabled', maxDiffPixels: 0, threshold: 0.2 },
  },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    browserName: 'chromium',
    baseURL: 'http://127.0.0.1:4176',
    locale: 'en-US',
    timezoneId: 'UTC',
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop-light', use: { viewport: { width: 1280, height: 900 }, colorScheme: 'light' } },
    { name: 'desktop-dark', use: { viewport: { width: 1280, height: 900 }, colorScheme: 'dark' } },
    { name: 'mobile-light', use: { viewport: { width: 390, height: 844 }, colorScheme: 'light', isMobile: true, hasTouch: true } },
    { name: 'mobile-dark', use: { viewport: { width: 390, height: 844 }, colorScheme: 'dark', isMobile: true, hasTouch: true } },
  ],
  webServer: {
    command: 'node scripts/browser/server.mjs',
    url: 'http://127.0.0.1:4176',
    reuseExistingServer: false,
  },
});
