/* Capture the live hero and the live carousel for visual review.
 *
 * Usage: node capture-live-review.js [url] [outDir]
 *
 * The hero and the carousel are the two areas the follow-up round
 * changed, so they are the two that need to be looked at by a human
 * before and after a deployment. The rest of the page is covered by
 * the automated checks.
 *
 * Headless only. The browser is closed before the script returns.
 */
const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const URL = process.argv[2] || 'https://hrithiksilawat.vercel.app/';
const OUT = path.resolve(process.argv[3] || path.join(__dirname, 'shots', 'live-review'));

/* The widths the review asks for, with the viewport height that
 * matches the device each width belongs to. */
const VIEWPORTS = [
  { name: '360', width: 360, height: 740 },
  { name: '390', width: 390, height: 844 },
  { name: '430', width: 430, height: 932 },
  { name: '768', width: 768, height: 1024 },
  { name: '1440', width: 1440, height: 900 },
];

const THEMES = ['dark', 'light'];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  try {
    for (const vp of VIEWPORTS) {
      for (const theme of THEMES) {
        const page = await browser.newPage();
        await page.setViewport({
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: vp.width <= 430 ? 2 : 1,
          isMobile: vp.width <= 768,
          hasTouch: vp.width <= 768,
        });

        await page.goto(URL, { waitUntil: 'networkidle0', timeout: 60000 });

        /* Set the theme before anything is measured, so the capture
         * shows the theme it is named for. */
        await page.evaluate((t) => {
          document.documentElement.setAttribute('data-theme', t);
          try {
            localStorage.setItem('theme', t);
          } catch (e) {
            /* storage may be blocked; the attribute is what counts */
          }
        }, theme);
        await new Promise((r) => setTimeout(r, 700));

        /* ---- hero ---- */
        const hero = await page.$('.hero');
        if (hero) {
          await hero.screenshot({
            path: path.join(OUT, `hero-${vp.name}-${theme}.png`),
          });
        }

        /* ---- carousel ---- */
        const stage = await page.$('#carouselStage');
        if (stage) {
          await stage.scrollIntoView();
          await new Promise((r) => setTimeout(r, 500));
          const carousel = await page.$('.carousel');
          if (carousel) {
            await carousel.screenshot({
              path: path.join(OUT, `carousel-${vp.name}-${theme}.png`),
            });
          }
        }

        console.log(`captured ${vp.name} ${theme}`);
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }

  console.log('screenshots in ' + OUT);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
