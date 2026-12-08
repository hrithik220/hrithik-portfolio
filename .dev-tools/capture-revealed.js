/* Captures a section with every reveal animation forced to its final
   state, so the capture is deterministic.

   The reveal is driven by an IntersectionObserver, which only fires for
   elements that pass through the viewport. A section captured by
   scrolling it into view and then screenshotting it can therefore be
   caught before its reveal has run, which makes the pixels depend on
   the scroll position rather than on the layout.

   Forcing the revealed state first removes that dependency. */
const puppeteer = require('puppeteer');

const URL = process.argv[2] || 'http://127.0.0.1:8899/';
const SECTION = process.argv[3] || 'research';
const WIDTH = Number(process.argv[4] || 1440);
const THEME = process.argv[5] || 'dark';
const TAG = process.argv[6] || 'x';
const OUT = '.dev-tools/shots/mobile-projects';

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars']
  });
  try {
    const page = await browser.newPage();
    await page.evaluateOnNewDocument((t) => {
      try { localStorage.setItem('hrithik-theme', t); } catch (e) {}
    }, THEME);
    await page.setViewport({ width: WIDTH, height: 900, deviceScaleFactor: 1 });
    await page.goto(URL, { waitUntil: 'networkidle0' });

    /* Scroll through the page so every observer has fired, then force
       the revealed state on everything. */
    await page.evaluate(async () => {
      const step = Math.round(window.innerHeight * 0.5);
      for (let y = 0; y < document.body.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise((r) => requestAnimationFrame(r));
      }
      window.scrollTo(0, 0);
      await new Promise((r) => setTimeout(r, 400));
      document.querySelectorAll('.rv, .rv--right, .rv--shot').forEach((el) => {
        el.style.opacity = '1';
        el.style.transform = 'none';
        el.style.transition = 'none';
      });
      document.querySelectorAll('[data-count]').forEach((el) => {
        const target = Number(el.getAttribute('data-count'));
        el.textContent = el.textContent.replace(/[\d,.]+/, target.toLocaleString('en-US'));
      });
      await new Promise((r) => setTimeout(r, 400));
    });

    /* A lazy image that has not decoded yet paints its placeholder, and
       when it does decode the pixels change. Every image is therefore
       asked to load and is waited for, so the capture shows the same
       thing in both builds. */
    await page.evaluate(async () => {
      const imgs = Array.from(document.querySelectorAll('img'));
      imgs.forEach((img) => { img.loading = 'eager'; });
      await Promise.all(imgs.map((img) => (img.complete
        ? Promise.resolve()
        : new Promise((res) => {
          img.addEventListener('load', res, { once: true });
          img.addEventListener('error', res, { once: true });
          setTimeout(res, 4000);
        }))));
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      await new Promise((r) => setTimeout(r, 500));
    });

    const el = await page.$('#' + SECTION);
    if (el) {
      await el.screenshot({ path: `${OUT}/rev-${TAG}-${SECTION}.png` });
      console.log('captured revealed ' + TAG + ' ' + SECTION);
    }
    await page.close();
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
