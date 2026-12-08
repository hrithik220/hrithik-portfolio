/* Playwright configuration.
 *
 * Two engines, for two kinds of device.
 *
 * WebKit is the engine Safari and every iOS browser use. The Facebook,
 * Instagram and LinkedIn in-app browsers on an iPhone are all WebKit,
 * so a bug that only appears there — a tap that a `click` handler never
 * receives, a control covered by an overlay, a layout that collides
 * because a phone reports a narrower viewport than a desktop browser
 * pretending to be one — is a WebKit bug, and only WebKit shows it.
 *
 * Edge is the Chromium engine on Windows, which is where the desktop
 * version of the site is read. It runs headless, like every other run
 * here: no visible browser window is ever opened.
 *
 * The base URL points at the local static server. The server has to be
 * running for these tests; `npm run verify` starts it.
 */
const { defineConfig, devices } = require('@playwright/test');

const PORT = process.env.VERIFY_PORT || '8899';
const BASE_URL = `http://127.0.0.1:${PORT}/`;

/* The iPhone profiles the tests run against. They are the real device
 * descriptions: a touch screen, a mobile user agent and a device pixel
 * ratio, so the layout is the one an iPhone gets rather than the one a
 * narrow desktop window gets. */
const IPHONE_PROFILES = [
  { name: 'iPhone SE (375x667)', viewport: { width: 375, height: 667 }, dpr: 2, ua: devices['iPhone SE'].userAgent },
  { name: 'iPhone 12 (390x844)', viewport: { width: 390, height: 844 }, dpr: 3, ua: devices['iPhone 12'].userAgent },
  { name: 'iPhone 14 Pro Max (430x932)', viewport: { width: 430, height: 932 }, dpr: 3, ua: devices['iPhone 14 Pro Max'].userAgent },
];

module.exports = defineConfig({
  testDir: './tests',
  timeout: 45000,
  expect: { timeout: 10000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],

  use: {
    baseURL: BASE_URL,
    headless: true,
    trace: 'off',
    video: 'off',
    screenshot: 'off',
  },

  projects: [
    /* ---- WebKit, on the phone profiles ---- */
    ...IPHONE_PROFILES.map((profile) => ({
      name: `webkit-${profile.name}`,
      testMatch:
        /(carousel|hero|skills|projects)\..*\.spec\.js|capitals\.spec\.js|carousel\.mobile\.spec\.js/,
      use: {
        browserName: 'webkit',
        viewport: profile.viewport,
        deviceScaleFactor: profile.dpr,
        isMobile: true,
        hasTouch: true,
        userAgent: profile.ua,
      },
    })),

    /* ---- Edge, on the desktop ---- */
    {
      name: 'edge-desktop',
      testMatch:
        /desktop\..*\.spec\.js|capitals\.spec\.js|skills\.spec\.js|projects\.spec\.js/,
      use: {
        browserName: 'chromium',
        channel: 'msedge',
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
        isMobile: false,
        hasTouch: false,
      },
    },
    {
      name: 'edge-laptop',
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
