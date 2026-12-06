/* Capture a showcase row by scrolling it into the viewport and taking a
 * full-viewport screenshot. Unlike an element clip, this shows exactly
 * what a visitor sees, so column-edge artefacts cannot be mistaken for
 * real clipping.
 *
 * Usage: node capture-row-viewport.js [selector] [width] [height] [name]
 */
const path = require('path');
const puppeteer = require('puppeteer');
const { launchBrowser, closeBrowser } = require('./browser');

const BASE = process.argv[2] || 'http://127.0.0.1:8899/';
const SELECTOR = process.argv[3] || '#showcase-ominelle';
const W = Number(process.argv[4]) || 1440;
const H = Number(process.argv[5]) || 900;
const NAME = process.argv[6] || 'row';

const OUT = path.resolve(__dirname, 'shots');

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts && document.fonts.ready).catch(() => {});

  // Trigger every reveal so nothing is captured mid-animation.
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
  console.log('  captured ' + out + '  (' + W + 'x' + H + ')');

  await browser.close();
})();
