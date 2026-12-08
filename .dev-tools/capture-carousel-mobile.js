/* Captures the Projects carousel on a phone at several widths, in both
   themes, for visual review. */
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const URL = process.argv[2] || 'http://127.0.0.1:8899/';
const SET = process.argv[3] || 'review';
const OUT = path.join(__dirname, 'shots', 'mobile-projects', SET);
const WIDTHS = [320, 360, 375, 390, 412, 430, 600, 700];
const THEMES = ['dark', 'light'];

async function setTheme(page, theme) {
  await page.evaluate((t) => {
    const root = document.documentElement;
    if (t === 'dark') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', t);
  }, theme);
  await new Promise((r) => setTimeout(r, 300));
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars']
  });
  try {
    const page = await browser.newPage();
    for (const theme of THEMES) {
      for (const w of WIDTHS) {
        await page.setViewport({
          width: w, height: w <= 430 ? 844 : 900,
          deviceScaleFactor: 2, isMobile: true, hasTouch: true
        });
        await page.goto(URL, { waitUntil: 'networkidle0' });
        await setTheme(page, theme);
        /* Scroll the carousel into view and let the reveals finish. */
        await page.evaluate(() => {
          const c = document.querySelector('#projectCarousel');
          if (c) c.scrollIntoView({ block: 'center' });
        });
        await new Promise((r) => setTimeout(r, 900));

        const el = await page.$('#projectCarousel');
        if (el) {
          await el.screenshot({ path: path.join(OUT, `carousel-${w}-${theme}.png`) });
        }
        console.log(`captured carousel ${w} ${theme}`);
      }
    }
    console.log('shots in ' + OUT);
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
