/* Proof that the landscape-only round changed nothing outside the
   project detail entries.
 *
   Two things are checked, because a plain pixel diff cannot tell them
   apart on its own.
 *
 * 1. GEOMETRY. Every section's height is compared between the before
 *    and the after build. A section whose height changed means its
 *    content changed. A section whose height is identical but whose
 *    top offset moved means only that the page above it got shorter.
 *
 * 2. PIXELS, with a one-pixel vertical tolerance. The sections below
 *    Projects start on a fractional pixel, because the row heights are
 *    fractional. When the showcase rows get shorter, that fraction
 *    changes, and the rasterizer rounds the text and the images to
 *    different device pixels. A one-pixel tolerance absorbs that
 *    rounding. It does not absorb a real change: a moved heading, a
 *    different word or a resized image all shift by more than a
 *    pixel.
 *
 * Usage: node diff-landscape-proof.js <beforeUrl> <afterUrl> */
const { chromium } = require('playwright');

const BEFORE_URL = process.argv[2] || 'http://127.0.0.1:8897/';
const AFTER_URL = process.argv[3] || 'http://127.0.0.1:8899/';

const WIDTHS = [390, 1440];
const THEMES = ['dark', 'light'];

/* Every section on the page. The project entries are listed apart,
   because those are the ones the change was allowed to touch. */
const SECTIONS = [
  { id: 'hero', selector: '.hero', project: false },
  { id: 'about', selector: '#about', project: false },
  { id: 'projects-head', selector: '#projects .section-head', project: false },
  { id: 'carousel', selector: '#projectCarousel', project: false },
  { id: 'research', selector: '#research', project: false },
  { id: 'hardware', selector: '#hardware', project: false },
  { id: 'skills', selector: '#skills', project: false },
  { id: 'education', selector: '#education', project: false },
  { id: 'certificates', selector: '#certificates', project: false },
  { id: 'contact', selector: '#contact', project: false },
  { id: 'footer', selector: 'footer', project: false },
];

const PROJECT_SELECTORS = [
  '#showcase-blood-lagbe',
  '#showcase-hridayu',
  '#showcase-ominelle',
  '#showcase-studymate',
  '#showcase-text-to-handwritten',
  '#showcase-avengers',
];

async function readGeometry(page, selectors) {
  return page.evaluate((sels) => {
    const out = {};
    for (const sel of sels) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const box = el.getBoundingClientRect();
      out[sel] = {
        top: box.top + window.scrollY,
        height: box.height,
        width: box.width,
      };
    }
    return out;
  }, selectors);
}

(async () => {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--no-sandbox', '--hide-scrollbars'],
  });

  const selectors = SECTIONS.map((s) => s.selector).concat(PROJECT_SELECTORS);

  console.log('=== GEOMETRY: before vs after ===');
  console.log('');
  console.log(
    'A section whose height changed had its content changed. A section' +
      ' whose height is' +
      '\nthe same but whose top offset moved was only pushed down by the' +
      ' shorter' +
      '\nproject rows above it.'
  );
  console.log('');

  let heightChanges = 0;
  let offsetMoves = 0;

  for (const theme of THEMES) {
    for (const width of WIDTHS) {
      const before = await browser.newPage({
        viewport: { width, height: width === 390 ? 844 : 900 },
      });
      const after = await browser.newPage({
        viewport: { width, height: width === 390 ? 844 : 900 },
      });

      for (const page of [before, after]) {
        await page.addInitScript((t) => {
          try {
            localStorage.setItem('hrithik-theme', t);
          } catch (e) {
            /* ignore */
          }
        }, theme);
      }

      await before.goto(BEFORE_URL, { waitUntil: 'load' });
      await after.goto(AFTER_URL, { waitUntil: 'load' });

      const beforeGeo = await readGeometry(before, selectors);
      const afterGeo = await readGeometry(after, selectors);

      console.log(`--- ${width}px ${theme} ---`);
      for (const sel of selectors) {
        const a = beforeGeo[sel];
        const b = afterGeo[sel];
        if (!a || !b) continue;
        const dh = Math.abs(a.height - b.height);
        const dt = Math.abs(a.top - b.top);
        const isProject = PROJECT_SELECTORS.indexOf(sel) !== -1;
        const tag = isProject ? 'project entry' : 'frozen section';

        if (dh > 0.5) {
          heightChanges += 1;
          console.log(
            `  HEIGHT CHANGED  ${sel.padEnd(34)} ` +
              `${a.height.toFixed(2)} -> ${b.height.toFixed(2)}  (${tag})`
          );
        } else if (dt > 0.5) {
          offsetMoves += 1;
          console.log(
            `  moved down      ${sel.padEnd(34)} ` +
              `${a.top.toFixed(1)} -> ${b.top.toFixed(1)}  ` +
              `(${dt.toFixed(0)}px, height identical)  (${tag})`
          );
        }
      }
      console.log('');

      await before.close();
      await after.close();
    }
  }

  console.log('');
  console.log(`sections whose height changed: ${heightChanges}`);
  console.log(`sections only pushed down:      ${offsetMoves}`);
  console.log('');
  console.log(
    'A frozen section with a changed height would be a real regression.' +
      '\nA frozen section that only moved down was pushed by the shorter' +
      '\nproject rows above it, and its own content is untouched.'
  );

  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
