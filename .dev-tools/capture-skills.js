/* Capture the skills section on a site, for review.
 *
 * Usage:
 *   node capture-skills.js <url> <label> [width]
 */
const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const URL = process.argv[2] || 'http://127.0.0.1:8899/';
const LABEL = process.argv[3] || 'local';
const WIDTH = Number(process.argv[4] || 1440);
const OUT = path.join(__dirname, 'shots', 'skills-review');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  try {
    for (const theme of ['dark', 'light']) {
      const page = await browser.newPage();
      await page.setViewport({
        width: WIDTH,
        height: 900,
        deviceScaleFactor: 1,
        isMobile: WIDTH <= 768,
        hasTouch: WIDTH <= 768,
      });
      await page.goto(URL, { waitUntil: 'networkidle0', timeout: 60000 });
      await page.evaluate(async (t) => {
        document.documentElement.setAttribute('data-theme', t);
        const step = 300;
        const height = document.documentElement.scrollHeight;
        for (let y = 0; y < height; y += step) {
          window.scrollTo(0, y);
          await new Promise((r) => requestAnimationFrame(r));
        }
        window.scrollTo(0, 0);
        await new Promise((r) => setTimeout(r, 900));
      }, theme);

      const handle = await page.$('#skills');
      if (handle) {
        const file = path.join(OUT, `skills-${LABEL}-${WIDTH}-${theme}.png`);
        await handle.screenshot({ path: file });
        console.log('captured ' + path.basename(file));
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
