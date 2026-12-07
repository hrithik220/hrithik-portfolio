/* Playwright config that points at the LIVE site.
 *
 * The repository's own playwright.config.js points at the local static
 * server. This one points at the deployed URL, so the same suites
 * (carousel touch, hero phone, Edge desktop, capitals) can be run
 * against production.
 *
 * Run with:
 *   npx playwright test -c .dev-tools/pw-live.config.js
 */
const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  /* This file lives in .dev-tools, so testDir is resolved from there.
   * The suites live one level up, in the repository's tests folder. */
  testDir: '../tests',
  timeout: 60000,
  expect: { timeout: 10000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],

  use: {
    baseURL: 'https://hrithiksilawat.vercel.app/',
    headless: true,
    trace: 'off',
    video: 'off',
    screenshot: 'off',
  },

  projects: [
    {
      name: 'live-webkit-iphone12',
      testMatch:
        /(carousel|hero)\..*\.spec\.js|capitals\.spec\.js|skills\.spec\.js|projects\.spec\.js/,
      use: {
        browserName: 'webkit',
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        userAgent: devices['iPhone 12'].userAgent,
      },
    },
    {
      name: 'live-edge-laptop',
      testMatch:
        /desktop\..*\.spec\.js|capitals\.spec\.js|skills\.spec\.js|projects\.spec\.js/,
      use: {
        browserName: 'chromium',
        channel: 'msedge',
        viewport: { width: 1366, height: 768 },
        deviceScaleFactor: 1,
        isMobile: false,
        hasTouch: false,
      },
    },
  ],
});
