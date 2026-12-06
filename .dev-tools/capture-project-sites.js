/* Capture genuine screenshots of the live projects for the product showcases.
 *
 * Each project is visited for real, allowed to settle, then captured at
 * desktop and mobile sizes. Screens that fail to load are skipped rather
 * than substituted — the caller decides what to do about them.
 *
 * Usage: node capture-project-sites.js
 */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');
const { launchBrowser, closeBrowser } = require('./browser');

const OUT_DIR = path.resolve(__dirname, '..', 'assets', 'images', 'projects');

/* Only sites that are genuinely live and genuinely Hrithik's work.
   'label' becomes the filename stem. */
const SITES = [
  { label: 'blood-lagbe',  url: 'https://blood-lagbe-7twz.onrender.com/' },
  { label: 'hridayu',      url: 'https://hridayu.vercel.app/' },
  { label: 'ominelle',     url: 'https://ominelle.vercel.app/' },
  { label: 'text-to-handwritten', url: 'https://text-to-handwritten-hrithik.vercel.app/' },
  { label: 'studymate',    url: 'https://hrithik220.github.io/studymate/' },
  { label: 'avengers',     url: 'https://hrithik220.github.io/avengers-health-monitor' }
];

const VIEWS = [
  { name: 'desktop', width: 1440, height: 900, mobile: false },
  { name: 'mobile',  width: 390,  height: 844, mobile: true }
];

const results = [];

async function capture(browser, site, view) {
  const page = await browser.newPage();
  await page.setViewport({
    width: view.width, height: view.height,
    deviceScaleFactor: 2, isMobile: view.mobile, hasTouch: view.mobile
  });
  await page.setUserAgent(view.mobile
    ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
    : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');

  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message)));

  let status = 'unknown';
  try {
    const resp = await page.goto(site.url, { waitUntil: 'networkidle2', timeout: 60000 });
    status = resp ? resp.status() : 'no-response';
  } catch (e) {
    status = 'navigation-error: ' + e.message.split('\n')[0];
  }

  // Let fonts, images and any entry animation settle.
  await page.evaluate(() => {
    if (document.fonts && document.fonts.ready) return document.fonts.ready;
  }).catch(() => {});
  await new Promise(r => setTimeout(r, 2500));

  // Scroll through the page so lazy content is present, then return to the top.
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.8;
    for (let y = 0; y < Math.min(document.body.scrollHeight, 6000); y += step) {
      window.scrollTo(0, y);
      await new Promise(r => setTimeout(r, 180));
    }
    window.scrollTo(0, 0);
  }).catch(() => {});
  await new Promise(r => setTimeout(r, 1200));

  const info = await page.evaluate(() => ({
    title: document.title,
    heading: (document.querySelector('h1, h2') || {}).textContent || '',
    scrollHeight: document.body.scrollHeight,
    images: document.images.length,
    brokenImages: Array.from(document.images).filter(i => i.complete && i.naturalWidth === 0).length
  })).catch(() => ({}));

  const file = path.join(OUT_DIR, site.label + '-' + view.name + '.png');
  try {
    await page.screenshot({ path: file, type: 'png' });
    const bytes = fs.statSync(file).size;
    results.push({ label: site.label, view: view.name, status, bytes, info, errors });
    console.log('  captured ' + site.label + '-' + view.name +
      '  [' + status + ']  ' + (bytes / 1024).toFixed(0) + ' KB  "' + info.title + '"');
  } catch (e) {
    results.push({ label: site.label, view: view.name, status, error: e.message, info, errors });
    console.log('  FAILED ' + site.label + '-' + view.name + ': ' + e.message.split('\n')[0]);
  }

  await page.close();
}

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await puppeteer.launch({
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });

  for (const site of SITES) {
    console.log('\n' + site.label + '  ' + site.url);
    for (const view of VIEWS) {
      await capture(browser, site, view);
    }
  }

  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'project-sites-report.json'),
    JSON.stringify(results, null, 2));
  console.log('\nReport written to .dev-tools/project-sites-report.json');
})();
