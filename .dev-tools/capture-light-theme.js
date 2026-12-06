/* Capture the same showcase row in the light theme to confirm the dark
 * product screenshots still sit well on the light canvas.
 *
 * Usage: node capture-light-theme.js [selector] [name] [width] [height]
 */
const path = require('path');
const puppeteer = require('puppeteer');
const { launchBrowser, closeBrowser } = require('./browser');

const BASE = process.argv[2] || 'http://127.0.0.1:8899/';
const SELECTOR = process.argv[3] || '#showcase-ominelle';
const NAME = process.argv[4] || 'light-row';
const W = Number(process.argv[5]) || 1440;
const H = Number(process.argv[6]) || 900;

const OUT = path.resolve(__dirname, 'shots');

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });

  await page.evaluateOnNewDocument(() => {
    try { localStorage.setItem('hrithik-theme', 'light'); } catch (_) { /* ignore */ }
  });

  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts && document.fonts.ready).catch(() => {});

  const theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  console.log('  theme: ' + theme);

  await page.evaluate(async () => {
    const step = window.innerHeight * 0.7;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise(r => setTimeout(r, 110));
    }
  });
  await new Promise(r => setTimeout(r, 1400));

  await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (el) el.scrollIntoView({ block: 'center' });
  }, SELECTOR);
  await new Promise(r => setTimeout(r, 900));

  const out = path.join(OUT, NAME + '.png');
  await page.screenshot({ path: out });
  console.log('  captured ' + out);

  await browser.close();
})();
