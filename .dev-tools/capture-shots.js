/* Captures screenshots of every major section for visual review.
 * Run: node capture-shots.js [url] [outDir]
 */
const puppeteer = require('puppeteer');
const { launchBrowser, closeBrowser } = require('./browser');
const fs = require('fs');
const path = require('path');

const URL = process.argv[2] || 'http://127.0.0.1:8899/';
const OUT = process.argv[3] || path.join(__dirname, 'shots');

const SHOTS = [
  { name: 'desktop-hero',    w: 1440, h: 900,  theme: 'light', scroll: 0 },
  { name: 'desktop-about',   w: 1440, h: 900,  theme: 'light', scroll: '#about' },
  { name: 'desktop-projects',w: 1440, h: 1000, theme: 'light', scroll: '#projects' },
  { name: 'desktop-research',w: 1440, h: 1000, theme: 'light', scroll: '#research' },
  { name: 'desktop-hardware',w: 1440, h: 1000, theme: 'light', scroll: '#hardware' },
  { name: 'desktop-hardware-lab', w: 1440, h: 1000, theme: 'light', scroll: '#hardware' },
  { name: 'desktop-skills',  w: 1440, h: 1000, theme: 'light', scroll: '#skills' },
  { name: 'desktop-contact', w: 1440, h: 1000, theme: 'light', scroll: '#contact' },
  { name: 'desktop-dark-hero',w:1440,h: 900,  theme: 'dark',  scroll: 0 },
  { name: 'desktop-dark-projects', w:1440,h:1000,theme:'dark',  scroll: '#projects' },
  { name: 'desktop-dark-contact', w:1440,h:1000,theme:'dark',  scroll: '#contact' },
  { name: 'mobile-hero',     w: 390,  h: 844,  theme: 'light', scroll: 0 },
  { name: 'mobile-projects', w: 390,  h: 844,  theme: 'light', scroll: '#projects' },
  { name: 'mobile-research', w: 390,  h: 844,  theme: 'light', scroll: '#research' },
  { name: 'mobile-contact',  w: 390,  h: 844,  theme: 'light', scroll: '#contact' },
  { name: 'mobile-dark-hero',w: 390,  h: 844,  theme: 'dark',  scroll: 0 },
  { name: 'tablet-projects', w: 768,  h: 1024, theme: 'light', scroll: '#projects' },

  /* ---- The cinematic space layer, in both themes and at the three
     widths named in the brief. The carousel gets its own shot because
     it is the piece that can break at a given width. ---- */
  { name: 'space-desktop-hero',      w: 1440, h: 900, theme: 'dark',  scroll: 0 },
  { name: 'space-desktop-carousel',   w: 1440, h: 900, theme: 'dark',  scroll: '#projectCarousel' },
  { name: 'space-tablet-carousel',   w: 768,  h: 1024, theme: 'dark', scroll: '#projectCarousel' },
  { name: 'space-mobile-carousel',   w: 390,  h: 844, theme: 'dark',  scroll: '#projectCarousel' },
  { name: 'space-light-carousel',    w: 1440, h: 900, theme: 'light', scroll: '#projectCarousel' },
  { name: 'space-desktop-about',     w: 1440, h: 900, theme: 'dark',  scroll: '#about' },
  { name: 'space-desktop-skills',    w: 1440, h: 900, theme: 'dark',  scroll: '#skills' },
  { name: 'space-mobile-hero',       w: 390,  h: 844, theme: 'dark',  scroll: 0 }
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await launchBrowser();

  for (const s of SHOTS) {
    const page = await browser.newPage();
    await page.setViewport({ width: s.w, height: s.h, deviceScaleFactor: 1 });
    await page.goto(URL, { waitUntil: 'networkidle2' });

    await page.evaluate(t => {
      localStorage.setItem('hrithik-theme', t);
      document.documentElement.setAttribute('data-theme', t);
    }, s.theme);

    // Walk the page so every lazy image and reveal has fired.
    await page.evaluate(async () => {
      const step = window.innerHeight * 0.8;
      for (let y = 0; y < document.body.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise(r => setTimeout(r, 100));
      }
    });

    if (s.scroll === 0) {
      await page.evaluate(() => window.scrollTo(0, 0));
    } else {
      await page.evaluate(sel => {
        const el = document.querySelector(sel);
        const nav = document.getElementById('nav');
        const off = nav ? nav.getBoundingClientRect().height + 18 : 80;
        /* A missing target must not abort the whole capture run: the shot
           is taken at the current scroll position instead. */
        const top = el ? el.getBoundingClientRect().top + window.scrollY - off : 0;
        window.scrollTo({ top: Math.max(0, top), behavior: 'instant' });
      }, s.scroll);
    }

    await new Promise(r => setTimeout(r, 700));

    const file = path.join(OUT, s.name + '.png');
    await page.screenshot({ path: file });
    console.log('captured ' + s.name + '  (' + s.w + 'x' + s.h + ', ' + s.theme + ')');
    await page.close();
  }

  await browser.close();
  console.log('\nScreenshots written to ' + OUT);
})().catch(e => { console.error('FAILED: ' + e.message); process.exit(2); });
