/* Measure true initial (no-scroll) payload vs full-page payload.
 * The main performance script scrolls the whole page, which forces every
 * lazy image to load. This separates initial load cost from total.
 */
const puppeteer = require('puppeteer');

const BASE = process.argv[2] || 'http://127.0.0.1:8899/';

async function measure(browser, label, viewport) {
  const page = await browser.newPage();
  await page.setViewport(viewport);

  const requested = [];
  page.on('response', async (res) => {
    try {
      const buf = await res.buffer();
      requested.push({ url: res.url(), bytes: buf.length });
    } catch (_) { /* ignore */ }
  });

  await page.goto(BASE, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 1500));

  const initial = requested.reduce((s, r) => s + r.bytes, 0);
  const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0];
    return { doc: n ? n.transferSize : 0, dcl: Math.round(performance.timing.domContentLoadedEventEnd - performance.timing.navigationStart) };
  });

  console.log('--- ' + label + ' initial load (no scroll) ---');
  console.log('  requests      : ' + requested.length);
  console.log('  total bytes   : ' + initial.toLocaleString() + ' B (' + (initial / 1024).toFixed(1) + ' KB)');
  console.log('  document      : ' + nav.doc.toLocaleString() + ' B');
  console.log('  DCL           : ' + nav.dcl + ' ms');

  const shots = requested.filter(r => r.url.includes('/projects/'));
  console.log('  project shots : ' + shots.length + ' files, ' + shots.reduce((s, r) => s + r.bytes, 0).toLocaleString() + ' B');
  for (const s of shots) {
    console.log('     ' + s.url.split('/').pop() + ' -> ' + s.bytes.toLocaleString() + ' B');
  }
  await page.close();
  return initial;
}

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  await measure(browser, 'desktop', { width: 1440, height: 900, deviceScaleFactor: 1 });
  await measure(browser, 'mobile', { width: 390, height: 844, deviceScaleFactor: 1 });
  await browser.close();
})();
