/* Capture the product showcase rows for review.
 * Usage: node capture-showcase.js
 */
const path = require('path');
const puppeteer = require('puppeteer');
const { launchBrowser, closeBrowser } = require('./browser');

const BASE = process.argv[2] || 'http://127.0.0.1:8899/';
const OUT = path.resolve(__dirname, 'shots');

const TARGETS = [
  { name: 'sc-intro',   selector: '.showcase-intro',        w: 1440, h: 900 },
  { name: 'sc-blood',   selector: '#showcase-blood-lagbe',   w: 1440, h: 1000 },
  { name: 'sc-hridayu', selector: '#showcase-hridayu',       w: 1440, h: 1000 },
  { name: 'sc-ominelle',selector: '#showcase-ominelle',      w: 1440, h: 1000 },
  { name: 'sc-studymate', selector: '#showcase-studymate',   w: 1440, h: 1000 },
  { name: 'sc-text',    selector: '#showcase-text-to-handwritten', w: 1440, h: 1000 },
  { name: 'sc-avengers',selector: '#showcase-avengers',      w: 1440, h: 1000 },
  { name: 'sc-group',   selector: '.group-head',            w: 1440, h: 900 },
  { name: 'sc-blood-m', selector: '#showcase-blood-lagbe',   w: 390,  h: 844 },
  { name: 'sc-hridayu-m', selector: '#showcase-hridayu',     w: 390,  h: 844 }
];

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  for (const t of TARGETS) {
    const page = await browser.newPage();
    await page.setViewport({ width: t.w, height: t.h, deviceScaleFactor: 1 });
    await page.goto(BASE, { waitUntil: 'networkidle0' });
    await page.evaluate(() => document.fonts && document.fonts.ready).catch(() => {});
    // Scroll through so every reveal has fired.
    await page.evaluate(async () => {
      const step = window.innerHeight * 0.7;
      for (let y = 0; y < document.body.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise(r => setTimeout(r, 110));
      }
    });
    await new Promise(r => setTimeout(r, 1400));
    const el = await page.$(t.selector);
    if (!el) { console.log('  MISSING ' + t.selector); await page.close(); continue; }
    await el.scrollIntoView();
    await new Promise(r => setTimeout(r, 700));
    await el.screenshot({ path: path.join(OUT, t.name + '.png') });
    console.log('  captured ' + t.name);
    await page.close();
  }
  await browser.close();
})();
