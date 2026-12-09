/* Captures every section of the page, so the before and after states of
 * a change can be pixel-diffed section by section.
 *
 * Usage: node capture-sections.js <label> <url>
 */
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const LABEL = process.argv[2] || 'before';
const URL = process.argv[3] || 'http://127.0.0.1:8899/';
const OUT = path.join(__dirname, 'shots', 'sections-' + LABEL);
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

const WIDTHS = [390, 1440];
const THEMES = ['dark', 'light'];

/* One entry per section of the page. The project detail entries are
 * broken out individually, because that is where the change is
 * allowed. */
const SECTIONS = [
  { id: 'hero', selector: '.hero' },
  { id: 'about', selector: '#about' },
  { id: 'projects-head', selector: '#projects .section-head' },
  { id: 'carousel', selector: '#projectCarousel' },
  { id: 'showcase-blood-lagbe', selector: '#showcase-blood-lagbe' },
  { id: 'showcase-hridayu', selector: '#showcase-hridayu' },
  { id: 'showcase-ominelle', selector: '#showcase-ominelle' },
  { id: 'showcase-studymate', selector: '#showcase-studymate' },
  { id: 'showcase-text-to-handwritten', selector: '#showcase-text-to-handwritten' },
  { id: 'showcase-avengers', selector: '#showcase-avengers' },
  { id: 'research', selector: '#research' },
  { id: 'hardware', selector: '#hardware' },
  { id: 'skills', selector: '#skills' },
  { id: 'education', selector: '#education' },
  { id: 'certificates', selector: '#certificates' },
  { id: 'contact', selector: '#contact' },
  { id: 'footer', selector: 'footer' },
];

async function settle(page) {
  await page.evaluate(async () => {
    const step = Math.round(window.innerHeight * 0.6);
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => requestAnimationFrame(r));
    }
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 600));

    /* Force the revealed state, so the capture does not depend on
     * where the observer happened to fire. */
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

    /* Hide the sticky header, the fixed backdrop and the back-to-top
     * control. All three are fixed or sticky to the viewport, so an
     * element screenshot paints them over whatever section happens to
     * be under them. Where that lands depends on the scroll offset,
     * which moves when a section above changes height, so they would
     * show up as a difference in a section that did not change.
     *
     * The header is captured on its own in the 'hero' shot, where the
     * page is at the top and it sits where it belongs. */
    document
      .querySelectorAll('header.nav, .nav, .nav-backdrop, .back-to-top, .totop')
      .forEach((el) => {
        el.style.visibility = 'hidden';
      });

    await new Promise((r) => setTimeout(r, 600));
  });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: EDGE,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'],
  });
  const manifest = [];
  try {
    for (const theme of THEMES) {
      for (const w of WIDTHS) {
        const page = await browser.newPage();
        await page.evaluateOnNewDocument((t) => {
          try { localStorage.setItem('hrithik-theme', t); } catch (e) {}
        }, theme);
        await page.setViewport({
          width: w, height: w === 390 ? 844 : 900, deviceScaleFactor: 1
        });
        await page.goto(URL, { waitUntil: 'networkidle0', timeout: 90000 });
        await settle(page);

        for (const sec of SECTIONS) {
          const el = await page.$(sec.selector);
          if (!el) {
            console.log('missing ' + sec.selector);
            continue;
          }
          const box = await el.boundingBox();
          if (!box || box.width < 1 || box.height < 1) continue;
          const file = `${sec.id}-${w}-${theme}.png`;
          await el.screenshot({ path: path.join(OUT, file) });
          manifest.push({
            id: sec.id,
            selector: sec.selector,
            viewport: String(w),
            theme,
            file,
          });
        }
        await page.close();
        console.log(`captured ${w} ${theme}`);
      }
    }
    fs.writeFileSync(
      path.join(OUT, 'manifest.json'),
      JSON.stringify(manifest, null, 2)
    );
    console.log(manifest.length + ' captures in ' + OUT);
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
