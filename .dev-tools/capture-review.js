/* Captures the hero and the carousel at the widths that matter, in both
 * themes, so they can be looked at before the site is published.
 *
 * The widths are the ones named in the brief, plus the two that sit
 * either side of the breakpoints the hero and the carousel change at.
 *
 * Usage:  node .dev-tools/capture-review.js [url] [outDir]
 */
const fs = require('fs');
const path = require('path');
const { launchBrowser } = require(path.join(__dirname, 'browser.js'));

const URL_ARG = process.argv[2] || 'http://127.0.0.1:8899/';
const OUT = process.argv[3] || path.join(__dirname, 'shots', 'review');

const VIEWPORTS = [
  { name: '360', w: 360, h: 800, mobile: true },
  { name: '390', w: 390, h: 844, mobile: true },
  { name: '430', w: 430, h: 932, mobile: true },
  { name: '768', w: 768, h: 1024, mobile: true },
  { name: '1440', w: 1440, h: 900, mobile: false },
];

const THEMES = ['dark', 'light'];

/* A plain delay. Puppeteer removed `page.waitForTimeout` in favour of
 * waiting on a condition, but here what is being waited for is the
 * browser settling after a theme change: a fixed pause is the honest
 * way to express it. */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await launchBrowser();

  try {
    for (const vp of VIEWPORTS) {
      const page = await browser.newPage();
      await page.setViewport({
        width: vp.w,
        height: vp.h,
        deviceScaleFactor: 1,
        isMobile: vp.mobile,
        hasTouch: vp.mobile,
      });

      for (const theme of THEMES) {
        await page.goto(URL_ARG, { waitUntil: 'load', timeout: 60000 });
        await page.evaluate((t) => {
          localStorage.setItem('hrithik-theme', t);
          document.documentElement.setAttribute('data-theme', t);
        }, theme);
        await page.evaluate(() => document.fonts.ready);
        await wait(900);

        /* The hero. */
        await page.screenshot({ path: path.join(OUT, `hero-${vp.name}-${theme}.png`) });

        /* The carousel, with the deck scrolled into view. */
        await page.evaluate(() => {
          const stage = document.querySelector('#carouselStage');
          if (stage) stage.scrollIntoView({ block: 'center' });
        });
        await wait(900);
        await page.screenshot({ path: path.join(OUT, `carousel-${vp.name}-${theme}.png`) });
      }

      await page.close();
      console.log('captured ' + vp.name + 'px');
    }
  } finally {
    await browser.close();
  }

  console.log('screenshots in ' + OUT);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
