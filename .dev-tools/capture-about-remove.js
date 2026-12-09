/* Captures the About section before and after the paragraph removal, at
   390 and 1440, in both themes.

   The reveals are forced to their final state and the counters are
   settled first, so the two sets can be compared pixel for pixel. */
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const URL = process.argv[2] || 'http://127.0.0.1:8899/';
const SET = process.argv[3] || 'before';
const SECTION = process.argv[4] || 'about';
const OUT = path.join(__dirname, 'shots', 'about-remove', SET);
const WIDTHS = [390, 1440];
const THEMES = ['dark', 'light'];

async function settle(page) {
  await page.evaluate(async () => {
    /* Let every observer fire. */
    const step = Math.round(window.innerHeight * 0.5);
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => requestAnimationFrame(r));
    }
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 400));

    /* Force the revealed state, so the capture does not depend on
       where the observer happened to fire. */
    document.querySelectorAll('.rv, .rv--right, .rv--shot').forEach((el) => {
      el.style.opacity = '1';
      el.style.transform = 'none';
      el.style.transition = 'none';
    });
    document.querySelectorAll('[data-count]').forEach((el) => {
      const target = Number(el.getAttribute('data-count'));
      const suffix = el.getAttribute('data-suffix') || '';
      el.textContent = target.toLocaleString('en-US') + suffix;
    });
    await new Promise((r) => setTimeout(r, 400));
  });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars']
  });
  try {
    for (const theme of THEMES) {
      for (const w of WIDTHS) {
        const page = await browser.newPage();
        await page.evaluateOnNewDocument((t) => {
          try { localStorage.setItem('hrithik-theme', t); } catch (e) {}
        }, theme);
        await page.setViewport({
          width: w, height: w === 390 ? 844 : 900, deviceScaleFactor: 2
        });
        await page.goto(URL, { waitUntil: 'networkidle0' });
        await settle(page);

        const el = await page.$('#' + SECTION);
        if (el) {
          await el.screenshot({ path: path.join(OUT, `${SECTION}-${w}-${theme}.png`) });
        }
        console.log(`captured ${SECTION} ${w} ${theme}`);
        await page.close();
      }
    }
    console.log('shots in ' + OUT);
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
