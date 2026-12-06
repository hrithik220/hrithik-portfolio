/* Capture a specific screen of a live project by dismissing overlays and
 * scrolling to a named section, for the multi-screen showcase galleries.
 *
 * Usage: node capture-project-views.js
 */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');
const { launchBrowser, closeBrowser } = require('./browser');

const OUT_DIR = path.resolve(__dirname, '..', 'assets', 'images', 'projects');

/* Each entry names a target site, a cleanup action for the live page, and
   the screens to capture. `selector` is the element to bring into view. */
const JOBS = [
  {
    label: 'avengers',
    url: 'https://hrithik220.github.io/avengers-health-monitor',
    // The app opens with a login modal; dismiss it before capturing.
    dismiss: async (page) => {
      await page.evaluate(() => {
        // Click any visible close / dismiss control on a modal overlay.
        const candidates = Array.from(document.querySelectorAll(
          'button, [role="button"], .close, .modal-close, [aria-label*="close" i], [aria-label*="Close"]'));
        for (const el of candidates) {
          const t = (el.textContent || '').trim().toLowerCase();
          const aria = (el.getAttribute('aria-label') || '').toLowerCase();
          const r = el.getBoundingClientRect();
          const visible = r.width > 0 && r.height > 0;
          if (visible && (t === 'close' || t === '×' || t === 'x' ||
              aria.includes('close') || t === 'skip' || t === 'continue as guest')) {
            el.click();
            return true;
          }
        }
        // Otherwise remove any element that looks like a modal backdrop.
        document.querySelectorAll('[class*="modal"], [class*="overlay"], [class*="backdrop"]')
          .forEach(el => el.remove());
        return false;
      });
      await new Promise(r => setTimeout(r, 1200));
    },
    screens: [
      { name: 'dashboard', scrollTo: null, y: 0 }
    ]
  },
  {
    label: 'ominelle',
    url: 'https://ominelle.vercel.app/',
    dismiss: async (page) => {},
    screens: [
      { name: 'collection', scrollTo: null, y: 900 }
    ]
  },
  {
    label: 'blood-lagbe',
    url: 'https://blood-lagbe-7twz.onrender.com/',
    dismiss: async (page) => {},
    screens: [
      { name: 'dashboard', scrollTo: null, y: 760 }
    ]
  },
  {
    label: 'hridayu',
    url: 'https://hridayu.vercel.app/',
    dismiss: async (page) => {},
    screens: [
      { name: 'how', scrollTo: null, y: 900 }
    ]
  }
];

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await puppeteer.launch({
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });

  for (const job of JOBS) {
    console.log('\n' + job.label + '  ' + job.url);
    for (const screen of job.screens) {
      const page = await browser.newPage();
      await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
      let status = 'unknown';
      try {
        const resp = await page.goto(job.url, { waitUntil: 'networkidle2', timeout: 60000 });
        status = resp ? resp.status() : 'no-response';
      } catch (e) {
        status = 'nav-error';
      }
      await page.evaluate(() => document.fonts && document.fonts.ready).catch(() => {});
      await new Promise(r => setTimeout(r, 2500));

      await job.dismiss(page);

      await page.evaluate(async (y) => {
        const step = window.innerHeight * 0.8;
        for (let s = 0; s < y; s += step) {
          window.scrollTo(0, s);
          await new Promise(r => setTimeout(r, 150));
        }
        window.scrollTo(0, y);
      }, screen.y).catch(() => {});
      await new Promise(r => setTimeout(r, 1500));

      const file = path.join(OUT_DIR, job.label + '-' + screen.name + '.png');
      try {
        await page.screenshot({ path: file, type: 'png' });
        console.log('  captured ' + job.label + '-' + screen.name +
          '  [' + status + ']  ' + (fs.statSync(file).size / 1024).toFixed(0) + ' KB');
      } catch (e) {
        console.log('  FAILED ' + job.label + '-' + screen.name + ': ' + e.message.split('\n')[0]);
      }
      await page.close();
    }
  }

  await browser.close();
})();
