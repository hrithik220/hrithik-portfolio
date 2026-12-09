/* Captures the frozen elements with the page shifted onto an integer
 * pixel boundary, so the rasterizer sees the same subpixel row in both
 * runs.
 *
 * The element screenshots are anchored to the element, so when the
 * content above it changes, the element lands on a different fractional
 * row and the PNG encoder produces a different image even though
 * nothing inside it changed. Nudging the whole document by a fraction
 * of a pixel before the capture puts every element back on the same
 * row, and a difference that survives that is a real change.
 *
 * Usage: node capture-frozen-elements-aligned.js <label> <url>
 */
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const LABEL = process.argv[2] || 'aligned-before';
const URL = process.argv[3] || 'http://127.0.0.1:8899/';
const OUT = path.resolve(__dirname, 'shots', 'elements-' + LABEL);
const WIDTHS = [390, 1440];
const THEMES = ['dark', 'light'];

/* The elements that must stay untouched. The About section is not in
 * this list: removing the paragraphs is the change under test. */
const SELECTORS = [
  { id: 'nav', selector: 'nav' },
  { id: 'hero', selector: '.hero' },
  { id: 'hero-title', selector: '.hero__title' },
  { id: 'hero-role', selector: '.hero__role' },
  { id: 'hero-bio', selector: '.hero__bio' },
  { id: 'hero-cta', selector: '.hero__cta' },
  { id: 'hero-portrait', selector: '.hero__portrait' },
  { id: 'hero-socials', selector: '.hero .socials' },
  { id: 'projects', selector: '#projects' },
  { id: 'projects-head', selector: '#projects .section-head' },
  { id: 'carousel', selector: '#projectCarousel' },
  { id: 'carousel-stage', selector: '#carouselStage' },
  { id: 'carousel-controls', selector: '#projectCarousel .carousel__controls' },
  { id: 'showcase-blood-lagbe', selector: '#showcase-blood-lagbe' },
  { id: 'showcase-hridayu', selector: '#showcase-hridayu' },
  { id: 'showcase-ominelle', selector: '#showcase-ominelle' },
  { id: 'showcase-studymate', selector: '#showcase-studymate' },
  { id: 'showcase-text-to-handwritten', selector: '#showcase-text-to-handwritten' },
  { id: 'showcase-avengers', selector: '#showcase-avengers' },
  { id: 'research', selector: '#research' },
  { id: 'research-figure', selector: '#research .rv' },
  { id: 'research-flow', selector: '#research .flow' },
  { id: 'hardware', selector: '#hardware' },
  { id: 'hardware-hw-0', selector: '#hardware .hw' },
  { id: 'hardware-hw-1', selector: '#hardware .hw' },
  { id: 'contact', selector: '#contact' },
  { id: 'contact-panel', selector: '#contact .contact__panel' },
  { id: 'contact-form', selector: '#contactForm' },
  { id: 'contact-actions', selector: '#contact .contact__actions' },
  { id: 'footer', selector: 'footer' },
  { id: 'footer-cols', selector: 'footer .footer__cols' },
  { id: 'about-statement', selector: '#about .about__statement' },
];

async function settle(page) {
  await page.evaluate(async () => {
    const step = Math.round(window.innerHeight * 0.5);
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => requestAnimationFrame(r));
    }
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 500));

    document.querySelectorAll('.rv, .rv--right, .rv--shot').forEach((el) => {
      el.style.opacity = '1';
      el.style.transform = 'none';
      el.style.transition = 'none';
    });
    document.querySelectorAll('[data-count]').forEach((el) => {
      const target = Number(el.getAttribute('data-count'));
      const suffix = el.getAttribute('data-suffix') || '';
      el.textContent = target.toLocaleString('en-US') + suffix;
    });

    /* Pin the document to an integer pixel origin, so every element
     * is rasterised on the same subpixel row in both runs. */
    const html = document.documentElement;
    const shift = (Math.round(window.innerWidth * 0.37) % 2) ? 0.5 : 0.25;
    html.style.setProperty('--align-shift', shift + 'px');
    html.style.position = 'relative';
    html.style.top = shift + 'px';
    await new Promise((r) => setTimeout(r, 500));
  });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars']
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
          width: w, height: w === 390 ? 844 : 900, deviceScaleFactor: 2
        });
        await page.goto(URL, { waitUntil: 'networkidle0' });
        await settle(page);

        for (const item of SELECTORS) {
          const els = await page.$$(item.selector);
          let i = 0;
          for (const el of els) {
            /* A hidden element has an empty box and cannot be shot. */
            const box = await el.boundingBox();
            if (!box || box.width < 1 || box.height < 1) continue;
            const file = `${item.id}-${i}-${w}-${theme}.png`;
            await el.screenshot({ path: path.join(OUT, file) });
            manifest.push({
              id: item.id,
              selector: item.selector,
              expect: false,
              viewport: String(w),
              theme,
              file,
            });
            i++;
          }
        }
        await page.close();
      }
    }
    fs.writeFileSync(
      path.join(OUT, 'manifest.json'),
      JSON.stringify(manifest, null, 2)
    );
    console.log('captured ' + manifest.length + ' into ' + OUT);
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
