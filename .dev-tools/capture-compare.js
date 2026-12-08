/* Compares one section between two builds, capturing each build twice.

   The point is to separate a real change from the noise of the capture.
   If the same build differs from itself by about as much as the two
   builds differ from each other, the difference is not a change. */
const puppeteer = require('puppeteer');

const URL = process.argv[2] || 'http://127.0.0.1:8899/';
const SECTION = process.argv[3] || 'research';
const WIDTH = Number(process.argv[4] || 1440);
const THEME = process.argv[5] || 'dark';
const TAG = process.argv[6] || 'x';
const OUT = '.dev-tools/shots/mobile-projects';

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars']
  });
  try {
    for (const n of [1, 2]) {
      const page = await browser.newPage();
      await page.evaluateOnNewDocument((t) => {
        try { localStorage.setItem('hrithik-theme', t); } catch (e) {}
      }, THEME);
      await page.setViewport({ width: WIDTH, height: 900, deviceScaleFactor: 1 });
      await page.goto(URL, { waitUntil: 'networkidle0' });
      await page.evaluate(async () => {
        const step = Math.round(window.innerHeight * 0.6);
        for (let y = 0; y < document.body.scrollHeight; y += step) {
          window.scrollTo(0, y);
          await new Promise((r) => requestAnimationFrame(r));
        }
        window.scrollTo(0, 0);
      });
      await new Promise((r) => setTimeout(r, 1200));
      const el = await page.$('#' + SECTION);
      if (el) {
        await el.screenshot({ path: `${OUT}/cmp-${TAG}-${n}.png` });
      }
      await page.close();
    }
    console.log('captured ' + TAG);
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
