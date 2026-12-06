/* Capture the projects section in viewport-sized slices, scrolling between
   them. Used to judge the overall rhythm of the showcase rows.
 * Usage: node capture-projects-flow.js
 */
const path = require('path');
const puppeteer = require('puppeteer');
const { launchBrowser, closeBrowser } = require('./browser');

const BASE = process.argv[2] || 'http://127.0.0.1:8899/';
const OUT = path.resolve(__dirname, 'shots');
const SLICE = 1400;

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: SLICE });
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts && document.fonts.ready).catch(() => {});
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.7;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise(r => setTimeout(r, 110));
    }
  });
  await new Promise(r => setTimeout(r, 1500));

  const start = await page.evaluate(() => {
    const s = document.getElementById('projects');
    return s.getBoundingClientRect().top + window.scrollY;
  });

  let i = 1;
  for (let y = start; y < start + 7000; y += SLICE) {
    await page.evaluate(v => window.scrollTo(0, v), y);
    await new Promise(r => setTimeout(r, 800));
    await page.screenshot({ path: path.join(OUT, 'flow-projects-' + i + '.png') });
    console.log('  captured flow-projects-' + i + ' at y=' + Math.round(y));
    i++;
    if (i > 6) break;
  }

  await browser.close();
})();
