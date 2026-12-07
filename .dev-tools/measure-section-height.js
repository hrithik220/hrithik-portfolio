/* Measure the height of a section on the live site and on a local
 * server, so the before and after heights can be compared.
 *
 * Usage:
 *   node measure-section-height.js <url> [sectionId] [width]
 */
const puppeteer = require('puppeteer');

const URL = process.argv[2] || 'http://127.0.0.1:8899/';
const SECTION = process.argv[3] || '#skills';
const WIDTH = Number(process.argv[4] || 390);

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({
      width: WIDTH,
      height: 844,
      deviceScaleFactor: 1,
      isMobile: WIDTH <= 768,
      hasTouch: WIDTH <= 768,
    });
    await page.goto(URL, { waitUntil: 'networkidle0', timeout: 60000 });
    await page.evaluate(async () => {
      const step = 300;
      const height = document.documentElement.scrollHeight;
      for (let y = 0; y < height; y += step) {
        window.scrollTo(0, y);
        await new Promise((r) => requestAnimationFrame(r));
      }
      window.scrollTo(0, 0);
      await new Promise((r) => setTimeout(r, 800));
    });

    const measured = await page.evaluate((selector) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        height: Math.round(r.height),
        width: Math.round(r.width),
        rows: document.querySelectorAll('#skills .bar').length,
        subjects: document.querySelectorAll('#skills .subjects__items > span').length,
      };
    }, SECTION);

    if (!measured) {
      console.log('no element matches ' + SECTION);
      return;
    }

    console.log(
      URL + '  ' + SECTION + ' at ' + WIDTH + 'px:  height=' +
        measured.height + 'px  width=' + measured.width +
        '  skillRows=' + measured.rows +
        '  subjectChips=' + measured.subjects
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
