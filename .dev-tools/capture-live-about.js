/* Captures the live deployed site for the About and Projects sections.
 *
 * Usage: node capture-live-about.js <url>
 */
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const URL = process.argv[2] || 'https://hrithiksilawat.vercel.app/';
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const OUT = path.join(__dirname, 'shots', 'live-about');

const VIEWS = [
  { name: 'about-390-dark', sel: '#about', w: 390, h: 844, theme: 'dark' },
  { name: 'about-390-light', sel: '#about', w: 390, h: 844, theme: 'light' },
  { name: 'about-1440-dark', sel: '#about', w: 1440, h: 900, theme: 'dark' },
  { name: 'about-1440-light', sel: '#about', w: 1440, h: 900, theme: 'light' },
  { name: 'carousel-390-dark', sel: '#projectCarousel', w: 390, h: 844, theme: 'dark' },
  { name: 'carousel-390-light', sel: '#projectCarousel', w: 390, h: 844, theme: 'light' },
  { name: 'carousel-1440-dark', sel: '#projectCarousel', w: 1440, h: 900, theme: 'dark' },
  { name: 'carousel-1440-light', sel: '#projectCarousel', w: 1440, h: 900, theme: 'light' },
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: EDGE,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'],
  });
  try {
    for (const v of VIEWS) {
      const page = await browser.newPage();
      await page.evaluateOnNewDocument((t) => {
        try { localStorage.setItem('hrithik-theme', t); } catch (e) {}
      }, v.theme);
      await page.setViewport({ width: v.w, height: v.h, deviceScaleFactor: 2 });
      await page.goto(URL, { waitUntil: 'networkidle0', timeout: 90000 });

      await page.evaluate(async () => {
        const step = Math.round(window.innerHeight * 0.6);
        for (let y = 0; y < document.body.scrollHeight; y += step) {
          window.scrollTo(0, y);
          await new Promise((r) => requestAnimationFrame(r));
        }
        window.scrollTo(0, 0);
        await new Promise((r) => setTimeout(r, 700));
        document.querySelectorAll('.rv, .rv--right, .rv--shot').forEach((el) => {
          el.style.opacity = '1';
          el.style.transform = 'none';
          el.style.transition = 'none';
        });
        document.querySelectorAll('[data-count]').forEach((el) => {
          const t = Number(el.getAttribute('data-count'));
          const s = el.getAttribute('data-suffix') || '';
          el.textContent = t.toLocaleString('en-US') + s;
        });
        await new Promise((r) => setTimeout(r, 700));
      });

      const el = await page.$(v.sel);
      if (el) {
        await el.screenshot({ path: path.join(OUT, v.name + '.png') });
        console.log('captured ' + v.name);
      } else {
        console.log('no element for ' + v.name);
      }
      await page.close();
    }
    console.log('shots in ' + OUT);
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
