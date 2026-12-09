/* Capture the frozen parts of the page element by element, so a
 * before/after comparison can prove that nothing outside the
 * whitelisted edits moved.
 *
 * Usage:
 *   node capture-frozen-elements.js before
 *   node capture-frozen-elements.js after
 *
 * A section screenshot is not enough on its own. Shortening one
 * paragraph moves everything below it up the page, so comparing whole
 * sections reports thousands of changed pixels even when only the
 * text changed. Capturing each element on its own removes that
 * coupling: if a project card is 40 pixels shorter, only that card's
 * crop changes and every other card stays byte-identical.
 *
 * The elements listed here are the ones that must not change. The
 * edited blocks — the About prose, the project descriptions and the
 * section leads — are captured too, so the report can show what did
 * change, but they are marked as expected.
 *
 * Headless only. The browser is closed before the script returns.
 */
const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const URL = process.argv[3] || 'http://127.0.0.1:8899/';
const LABEL = process.argv[2] || 'before';
const OUT = path.resolve(__dirname, 'shots', 'elements-' + LABEL);

/* Each entry is one element that is compared on its own.
 *
 * `expect` marks an element as one of the blocks this round was
 * allowed to edit. Its crop is expected to differ; the diff report
 * separates those from the frozen ones.
 */
const ELEMENTS = [
  /* Header and hero. */
  { id: 'nav', selector: 'nav', expect: false },
  { id: 'hero', selector: '.hero', expect: false },
  { id: 'hero-title', selector: '.hero__title', expect: false },
  { id: 'hero-role', selector: '.hero__role', expect: false },
  { id: 'hero-bio', selector: '.hero__bio', expect: false },
  { id: 'hero-cta', selector: '.hero__cta', expect: false },
  { id: 'hero-portrait', selector: '.hero__portrait', expect: false },
  { id: 'hero-socials', selector: '.hero .socials', expect: false },

  /* About. Two paragraphs were removed, so the section, the prose column
   * and the grid are all shorter and are expected to differ. The italic
   * statement itself is untouched and must not change. */
  { id: 'about', selector: '#about', expect: true },
  { id: 'about-statement', selector: '#about .about__statement', expect: false },
  { id: 'about-prose', selector: '#about .about__prose', expect: true },
  { id: 'about-grid', selector: '#about .about__grid', expect: true },

  /* Projects. The lead and the descriptions were shortened, so the
   * copy is expected to differ; the card frames, the stack tags and
   * the action buttons must not. */
  { id: 'projects', selector: '#projects', expect: false },
  { id: 'projects-head', selector: '#projects .section-head', expect: true },
  { id: 'carousel', selector: '#projectCarousel', expect: false },
  { id: 'carousel-stage', selector: '#carouselStage', expect: false },
  { id: 'carousel-controls', selector: '#projectCarousel .carousel__controls', expect: false },
  { id: 'showcase-intro', selector: '#projects .showcase-intro', expect: true },
  { id: 'showcase-intro-body', selector: '#projects .showcase-intro__body', expect: true },
  { id: 'showcase-blood-lagbe', selector: '#showcase-blood-lagbe', expect: false },
  { id: 'showcase-hridayu', selector: '#showcase-hridayu', expect: false },
  { id: 'showcase-ominelle', selector: '#showcase-ominelle', expect: false },
  { id: 'showcase-studymate', selector: '#showcase-studymate', expect: false },
  { id: 'showcase-text-to-handwritten', selector: '#showcase-text-to-handwritten', expect: false },
  { id: 'showcase-avengers', selector: '#showcase-avengers', expect: false },

  /* Research and thesis. */
  { id: 'research', selector: '#research', expect: false },
  { id: 'research-head', selector: '#research .section-head', expect: true },
  { id: 'research-figure', selector: '#research .rv', expect: false },
  { id: 'research-flow', selector: '#research .flow', expect: false },

  /* Hardware. */
  { id: 'hardware', selector: '#hardware', expect: false },
  { id: 'hardware-head', selector: '#hardware .section-head', expect: true },
  { id: 'hardware-devices', selector: '#hardware .devices', expect: false },
  { id: 'hardware-hw', selector: '#hardware .hw', expect: false },

  /* Contact and footer. */
  { id: 'contact', selector: '#contact', expect: false },
  { id: 'contact-panel', selector: '#contact .contact__panel', expect: false },
  { id: 'contact-form', selector: '#contactForm', expect: false },
  { id: 'contact-actions', selector: '#contact .contact__actions', expect: false },
  { id: 'footer', selector: 'footer', expect: false },
  { id: 'footer-cols', selector: 'footer .footer__cols', expect: false },
  { id: 'to-top', selector: '#toTop', expect: false },
];

const VIEWPORTS = [
  { name: '390', width: 390, height: 844 },
  { name: '1440', width: 1440, height: 900 },
];

const THEMES = ['dark', 'light'];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  const manifest = [];
  const missing = new Set();

  try {
    for (const vp of VIEWPORTS) {
      for (const theme of THEMES) {
        const page = await browser.newPage();
        await page.setViewport({
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: 1,
          isMobile: vp.width <= 768,
          hasTouch: vp.width <= 768,
        });

        await page.goto(URL, { waitUntil: 'networkidle0', timeout: 60000 });
        await page.evaluate((t) => {
          document.documentElement.setAttribute('data-theme', t);
        }, theme);

        /* Settle the reveal animations and the carousel so both runs
         * capture the same state.
         *
         * The carousel is a scroll-snap strip, and scrolling the page
         * through it leaves it resting wherever the snap landed. That
         * differs between runs, so the strip is put back to its first
         * card before anything is captured. */
        await page.evaluate(async () => {
          const step = 300;
          const height = document.documentElement.scrollHeight;
          for (let y = 0; y < height; y += step) {
            window.scrollTo(0, y);
            await new Promise((r) => requestAnimationFrame(r));
          }
          window.scrollTo(0, 0);
          await new Promise((r) => setTimeout(r, 900));
        });

        /* Wait for the web fonts, then park the carousel on its first
         * card and let the scroll-snap settle there. */
        await page.evaluate(async () => {
          if (document.fonts && document.fonts.ready) {
            await document.fonts.ready;
          }
          const stage = document.getElementById('carouselStage');
          if (stage) {
            stage.scrollLeft = 0;
            await new Promise((r) => setTimeout(r, 600));
            stage.scrollLeft = 0;
            await new Promise((r) => setTimeout(r, 300));
          }
        });

        for (const el of ELEMENTS) {
          const handles = await page.$$(el.selector);
          if (!handles.length) {
            missing.add(el.selector);
            continue;
          }
          for (let i = 0; i < handles.length; i++) {
            const suffix = handles.length > 1 ? `-${i}` : '';
            const id = `${el.id}${suffix}`;
            const file = path.join(OUT, `${id}-${vp.name}-${theme}.png`);
            try {
              await handles[i].screenshot({ path: file });
              manifest.push({
                id,
                selector: el.selector,
                expect: el.expect,
                viewport: vp.name,
                theme,
                file: path.basename(file),
              });
            } catch (err) {
              console.log('FAILED ' + id + ': ' + err.message);
            }
          }
        }

        console.log(`captured ${vp.name} ${theme}`);
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }

  fs.writeFileSync(
    path.join(OUT, 'manifest.json'),
    JSON.stringify(manifest, null, 2)
  );

  if (missing.size) {
    console.log('');
    console.log('selectors that matched nothing:');
    for (const s of missing) console.log('  ' + s);
  }
  console.log('');
  console.log('element captures in ' + OUT);
  console.log(manifest.length + ' captures');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
