/* Measures the noise floor of the capture itself, with the counters
   settled first.
 *
 * The page animates its numbers with requestAnimationFrame, so the
 * final value depends on frame timing and lands on a slightly different
 * number on every run. A section that contains a counter therefore
 * cannot be compared pixel for pixel between two runs of the same
 * build.
 *
 * This script waits for every counter to reach its final value and
 * then captures the same section twice, so the two runs can be
 * compared against each other. The result is the true noise floor. */
const puppeteer = require('puppeteer');

const URL = process.argv[2] || 'http://127.0.0.1:8899/';
const SECTION = process.argv[3] || 'research';
const WIDTH = Number(process.argv[4] || 1440);
const THEME = process.argv[5] || 'dark';
const OUT = process.argv[6] || '.dev-tools/shots/mobile-projects';

async function settle(page) {
  await page.evaluate(async () => {
    /* Wait for every counter to reach the value it is counting to. */
    const deadline = Date.now() + 4000;
    while (Date.now() < deadline) {
      const pending = Array.from(document.querySelectorAll('[data-count]')).some((el) => {
        const target = el.getAttribute('data-count');
        const shown = el.textContent.replace(/[^0-9.]/g, '');
        return Math.abs(Number(shown) - Number(target)) > 1;
      });
      if (!pending) break;
      await new Promise((r) => requestAnimationFrame(r));
    }
    await new Promise((r) => setTimeout(r, 600));
  });
}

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
      await settle(page);
      const el = await page.$('#' + SECTION);
      if (el) {
        await el.screenshot({ path: `${OUT}/settled-${SECTION}-${n}.png` });
        console.log('captured settled run ' + n);
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
