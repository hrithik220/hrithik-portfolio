/* Diagnose the desktop LCP = 0 reading in verify-performance.js.
 * Chrome's LCP entries expose renderTime/loadTime; startTime can be 0 in
 * some headless configurations. Measure all three fields plus the
 * candidate element so we can report a real number.
 */
const puppeteer = require('puppeteer');

const BASE = process.argv[2] || 'http://127.0.0.1:8899/';

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });

  for (const vp of [{ w: 1440, h: 900, label: 'desktop' }, { w: 390, h: 844, label: 'mobile' }]) {
    const page = await browser.newPage();
    await page.setViewport({ width: vp.w, height: vp.h, deviceScaleFactor: 1 });

    await page.evaluateOnNewDocument(() => {
      window.__lcpEntries = [];
      new PerformanceObserver(list => {
        for (const e of list.getEntries()) {
          window.__lcpEntries.push({
            startTime: e.startTime,
            renderTime: e.renderTime,
            loadTime: e.loadTime,
            size: e.size,
            url: e.url || null,
            tag: e.element ? e.element.tagName + '.' + (e.element.className || '').toString().slice(0, 50) : null
          });
        }
      }).observe({ type: 'largest-contentful-paint', buffered: true });
    });

    await page.goto(BASE, { waitUntil: 'load' });

    await page.evaluate(async () => {
      const step = window.innerHeight * 0.8;
      for (let y = 0; y < document.body.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise(r => setTimeout(r, 120));
      }
    });
    await new Promise(r => setTimeout(r, 2000));

    const entries = await page.evaluate(() => window.__lcpEntries);
    console.log('--- ' + vp.label + ' (' + vp.w + 'x' + vp.h + ') ---');
    if (!entries.length) {
      console.log('  NO LCP ENTRIES CAPTURED');
    }
    for (const e of entries) {
      console.log('  start=' + Math.round(e.startTime) + ' render=' + Math.round(e.renderTime) +
        ' load=' + Math.round(e.loadTime) + ' size=' + e.size + ' tag=' + e.tag +
        ' url=' + (e.url ? e.url.split('/').pop() : '-'));
    }
    console.log('  count: ' + entries.length);
    await page.close();
  }

  await browser.close();
})();
