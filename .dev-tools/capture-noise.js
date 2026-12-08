/* Captures the same section twice from the same build, so the pixel diff
   tool can be measured against the noise floor of the capture itself.
   A section that differs between two runs of the same build is not
   evidence of a change. */
const puppeteer = require('puppeteer');

const URL = process.argv[2] || 'http://127.0.0.1:8899/';
const SECTION = process.argv[3] || 'research';
const WIDTH = Number(process.argv[4] || 1440);
const THEME = process.argv[5] || 'dark';
const OUT = process.argv[6] || '.dev-tools/shots/mobile-projects';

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
      await new Promise((r) => setTimeout(r, 900));
      const el = await page.$('#' + SECTION);
      if (el) {
        await el.screenshot({ path: `${OUT}/noise-${SECTION}-${n}.png` });
        console.log('captured run ' + n);
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
