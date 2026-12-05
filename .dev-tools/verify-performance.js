/* Performance measurement: Core Web Vitals proxies, asset weight, and a
   layout-shift check. Runs against a locally served copy.

   Usage: node verify-performance.js [url]
*/
const puppeteer = require('puppeteer');

const BASE = process.argv[2] || 'http://127.0.0.1:8899/';

function check(label, ok, detail) {
  console.log((ok ? '  PASS  ' : '  FAIL  ') + label + (detail !== undefined ? '  [' + detail + ']' : ''));
  if (!ok) process.exitCode = 1;
}

async function measureViewport(browser, width, height, label) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });

  const bytesByType = {};
  const requestCount = { total: 0 };
  page.on('response', async r => {
    requestCount.total++;
    try {
      const h = r.headers();
      const len = parseInt(h['content-length'] || '0', 10);
      const ct = (h['content-type'] || '').split(';')[0];
      bytesByType[ct] = (bytesByType[ct] || 0) + len;
    } catch (e) { /* ignore */ }
  });

  await page.evaluateOnNewDocument(() => {
    window.__cls = 0;
    window.__shifts = [];
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) {
          window.__cls += entry.value;
          window.__shifts.push({ value: entry.value, sources: (entry.sources || []).length });
        }
      }
    }).observe({ type: 'layout-shift', buffered: true });

    window.__lcp = 0;
    new PerformanceObserver(list => {
      const entries = list.getEntries();
      window.__lcp = entries[entries.length - 1].startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });

    // Fallback reader: pulls the buffered LCP entries straight off the
    // timeline. The observer callback above can miss the final entry
    // because Chrome delivers LCP in a separate task.
    window.__readLcp = () => {
      const entries = performance.getEntriesByType('largest-contentful-paint');
      if (!entries.length) return window.__lcp || 0;
      const last = entries[entries.length - 1];
      return last.renderTime || last.loadTime || last.startTime || window.__lcp || 0;
    };

    window.__fcp = 0;
    new PerformanceObserver(list => {
      window.__fcp = list.getEntries()[0].startTime;
    }).observe({ type: 'paint', buffered: true });

    window.__longTasks = [];
    try {
      new PerformanceObserver(list => {
        for (const e of list.getEntries()) window.__longTasks.push(Math.round(e.duration));
      }).observe({ type: 'longtask', buffered: true });
    } catch (e) { /* not supported */ }
  });

  const t0 = Date.now();
  await page.goto(BASE, { waitUntil: 'load' });
  const loadMs = Date.now() - t0;

  // Scroll the page the way a reader does, then settle.
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.8;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise(r => setTimeout(r, 120));
    }
  });
  await new Promise(r => setTimeout(r, 2000));

  const vitals = await page.evaluate(() => ({
    cls: window.__cls,
    shifts: window.__shifts,
    lcp: Math.round(window.__readLcp()),
    fcp: Math.round(window.__fcp),
    longTasks: window.__longTasks,
    domContentLoaded: Math.round(performance.timing.domContentLoadedEventEnd - performance.timing.navigationStart),
    loadEvent: Math.round(performance.timing.loadEventEnd - performance.timing.navigationStart),
    transferSize: Math.round(performance.getEntriesByType('navigation')[0].transferSize || 0),
    resourceCount: performance.getEntriesByType('resource').length,
    resourceBytes: Math.round(performance.getEntriesByType('resource')
      .reduce((s, r) => s + (r.transferSize || 0), 0))
  }));

  // Measure scroll frame rate over a scripted scroll.
  const fps = await page.evaluate(async () => {
    let frames = 0;
    let running = true;
    const tick = () => { frames++; if (running) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    const start = performance.now();
    const total = 3000;
    const step = window.innerHeight / 12;
    while (performance.now() - start < total) {
      window.scrollBy(0, step);
      await new Promise(r => requestAnimationFrame(r));
    }
    running = false;
    const elapsed = performance.now() - start;
    return Math.round((frames / elapsed) * 1000);
  });

  await page.close();

  const totalBytes = Object.values(bytesByType).reduce((a, b) => a + b, 0);
  console.log('\n--- ' + label + ' (' + width + 'x' + height + ') ---');
  console.log('  requests            : ' + requestCount.total);
  console.log('  resource bytes      : ' + vitals.resourceBytes.toLocaleString() + ' B');
  console.log('  document bytes      : ' + vitals.transferSize.toLocaleString() + ' B');
  console.log('  FCP                 : ' + vitals.fcp + ' ms');
  console.log('  LCP                 : ' + vitals.lcp + ' ms');
  console.log('  CLS                 : ' + vitals.cls.toFixed(4));
  console.log('  DOMContentLoaded    : ' + vitals.domContentLoaded + ' ms');
  console.log('  load event          : ' + vitals.loadEvent + ' ms');
  console.log('  long tasks (>50ms)  : ' + (vitals.longTasks.length ? vitals.longTasks.join(', ') : 'none'));
  console.log('  scroll FPS          : ' + fps);
  console.log('  layout shifts       : ' + (vitals.shifts.length
    ? vitals.shifts.map(s => s.value.toFixed(4)).join(', ') : 'none'));

  return { vitals, fps, requestCount: requestCount.total };
}

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });

  const desktop = await measureViewport(browser, 1440, 900, 'Desktop');
  const mobile = await measureViewport(browser, 390, 844, 'Mobile');

  console.log('\n=== Target assessment ===');
  check('Desktop LCP <= 2500 ms', desktop.vitals.lcp <= 2500, desktop.vitals.lcp + ' ms');
  check('Mobile LCP <= 2500 ms', mobile.vitals.lcp <= 2500, mobile.vitals.lcp + ' ms');
  check('Desktop CLS <= 0.1', desktop.vitals.cls <= 0.1, desktop.vitals.cls.toFixed(4));
  check('Mobile CLS <= 0.1', mobile.vitals.cls <= 0.1, mobile.vitals.cls.toFixed(4));
  check('Desktop scroll >= 55 FPS', desktop.fps >= 55, desktop.fps + ' fps');
  check('Mobile scroll >= 55 FPS', mobile.fps >= 55, mobile.fps + ' fps');
  check('Total page weight < 1.5 MB',
    desktop.vitals.resourceBytes < 1500000,
    (desktop.vitals.resourceBytes / 1024).toFixed(0) + ' KB');

  await browser.close();
})();
