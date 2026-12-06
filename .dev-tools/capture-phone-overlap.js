// Capture the phone viewport exactly where the card text and the
// "Shipped & live" eyebrow meet, so the overlap can be looked at.
const puppeteer = require('puppeteer');
const { launchBrowser, closeBrowser } = require('./browser');
const path = require('path');
const URL = process.argv[2] || 'http://127.0.0.1:8899/';
const OUT = path.join(__dirname, 'shots');

(async () => {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await page.goto(URL, { waitUntil: 'networkidle2' });
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.85;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 80));
    }
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 300));
  });

  /* Scroll so the eyebrow sits in the middle of the viewport. */
  const target = await page.evaluate(() => {
    const e = Array.from(document.querySelectorAll('.eyebrow--accent')).find((x) => /Shipped/i.test(x.textContent));
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return r.top + window.scrollY - 300;
  });

  if (target !== null) {
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), target);
    await new Promise((r) => setTimeout(r, 700));
    await page.screenshot({ path: path.join(OUT, 'phone-eyebrow-overlap.png') });
    console.log('captured at scrollY', Math.round(target));
  } else {
    console.log('eyebrow not found');
  }

  await browser.close();
})();
