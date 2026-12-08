/* Captures the "before" and "after" sets for the mobile-projects round.

   The freeze rule asks for:
     - every section at 390 px and 1440 px, light and dark
     - the Projects section at 1024, 1280, 1440 and 1920

   The same script is used for both sets, so the diff compares like with
   like. Output goes to .dev-tools/shots/mobile-projects/<set>/. */
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const URL = process.argv[2] || 'http://127.0.0.1:8899/';
const SET = process.argv[3] || 'before';

const OUT = path.join(__dirname, 'shots', 'mobile-projects', SET);

const SECTION_WIDTHS = [390, 1440];
const PROJECTS_WIDTHS = [1024, 1280, 1440, 1920];
const THEMES = ['dark', 'light'];

/* The sections that are captured at 390 and 1440. */
const SECTIONS = [
  { id: 'top', label: 'top' },
  { id: 'about', label: 'about' },
  { id: 'projects', label: 'projects' },
  { id: 'research', label: 'research' },
  { id: 'hardware', label: 'hardware' },
  { id: 'skills', label: 'skills' },
  { id: 'education', label: 'education' },
  { id: 'certificates', label: 'certificates' },
  { id: 'contact', label: 'contact' },
  { id: 'bottom', label: 'bottom' }
];

async function setTheme(page, theme) {
  await page.evaluate((t) => {
    const root = document.documentElement;
    if (t === 'dark') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', t);
    try { localStorage.setItem('theme', t); } catch (e) {}
  }, theme);
  await new Promise((r) => setTimeout(r, 350));
}

/* Scrolls the whole page once so every reveal animation has fired, then
   returns to the top. Without this a section can screenshot mid-fade. */
async function settle(page) {
  await page.evaluate(async () => {
    const step = Math.round(window.innerHeight * 0.6);
    const max = document.body.scrollHeight;
    for (let y = 0; y < max; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => requestAnimationFrame(r));
    }
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 120));
  });
  await new Promise((r) => setTimeout(r, 700));
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars']
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

    for (const theme of THEMES) {
      /* --- Sections at 390 and 1440 --- */
      for (const w of SECTION_WIDTHS) {
        await page.setViewport({ width: w, height: w === 390 ? 844 : 900, deviceScaleFactor: 1 });
        await page.goto(URL, { waitUntil: 'networkidle0' });
        await setTheme(page, theme);
        await settle(page);

        for (const sec of SECTIONS) {
          const handle = await page.evaluateHandle((label) => {
            if (label === 'top') return document.body;
            if (label === 'bottom') {
              const c = document.querySelector('.contact__panel') ||
                        document.querySelector('#contact') || document.body;
              return c;
            }
            return document.querySelector('#' + label) || document.body;
          }, sec.label);

          const el = handle.asElement();
          if (!el) continue;
          const file = path.join(OUT, `sec-${sec.label}-${w}-${theme}.png`);
          try {
            await el.screenshot({ path: file });
          } catch (e) {
            /* A section taller than the capture limit is shot by viewport
               instead, so the set is complete either way. */
            await page.screenshot({ path: file });
          }
        }
        console.log(`captured sections ${w} ${theme}`);
      }

      /* --- Projects section at the desktop widths --- */
      for (const w of PROJECTS_WIDTHS) {
        await page.setViewport({ width: w, height: w >= 1440 ? 900 : 1024, deviceScaleFactor: 1 });
        await page.goto(URL, { waitUntil: 'networkidle0' });
        await setTheme(page, theme);
        await settle(page);

        const el = await page.$('#projects');
        if (el) {
          await el.screenshot({ path: path.join(OUT, `projects-${w}-${theme}.png`) });
        }
        console.log(`captured projects ${w} ${theme}`);
      }
    }

    console.log('shots in ' + OUT);
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
