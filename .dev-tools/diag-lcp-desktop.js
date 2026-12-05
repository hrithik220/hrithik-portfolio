/* Identify the desktop LCP element and why it is late.
 *
 * `diag-lcp.js` captured no entries at all on desktop, so the performance
 * script fell back to FCP. This records paint timing, LCP candidates and
 * the resource timeline so the blocking step is visible.
 *
 * Usage: node .dev-tools/diag-lcp-desktop.js [url]
 */
const puppeteer = require('puppeteer');

const BASE = process.argv[2] || 'http://127.0.0.1:8905/';

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    protocolTimeout: 240000
  });

  for (const vp of [{ w: 1440, h: 900, label: 'desktop' }, { w: 1920, h: 1080, label: 'desktop-wide' }]) {
    const page = await browser.newPage();
    await page.setViewport({ width: vp.w, height: vp.h, deviceScaleFactor: 1 });

    const requests = [];
    page.on('response', (res) => {
      const t = res.timing();
      requests.push({
        url: res.url().split('/').pop() || '/',
        status: res.status(),
        type: res.request().resourceType(),
        start: Math.round(t.requestTime ? t.startTime : 0),
        responseEnd: Math.round(t.responseEnd)
      });
    });

    await page.evaluateOnNewDocument(() => {
      window.__lcp = [];
      window.__paints = [];
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          window.__lcp.push({
            startTime: Math.round(e.startTime),
            renderTime: Math.round(e.renderTime),
            size: e.size,
            tag: e.element
              ? e.element.tagName + '.' + (e.element.className || '').toString().trim().split(/\s+/).slice(0, 3).join('.')
              : null,
            src: e.element && e.element.getAttribute ? e.element.getAttribute('src') : null,
            text: e.element && e.element.textContent ? e.element.textContent.trim().slice(0, 60) : null
          });
        }
      }).observe({ type: 'largest-contentful-paint', buffered: true });

      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          window.__paints.push({ name: e.name, startTime: Math.round(e.startTime) });
        }
      }).observe({ type: 'paint', buffered: true });
    });

    const t0 = Date.now();
    await page.goto(BASE, { waitUntil: 'load' });
    await new Promise((r) => setTimeout(r, 3500));

    const data = await page.evaluate(() => ({
      lcp: window.__lcp,
      paints: window.__paints,
      nav: performance.getEntriesByType('navigation').map((n) => ({
        responseEnd: Math.round(n.responseEnd),
        domContentLoaded: Math.round(n.domContentLoadedEventEnd),
        load: Math.round(n.loadEventEnd),
        transferSize: n.transferSize
      })),
      resources: performance.getEntriesByType('resource')
        .map((r) => ({
          name: r.name.split('/').pop(),
          type: r.initiatorType,
          start: Math.round(r.startTime),
          end: Math.round(r.responseEnd),
          size: r.transferSize
        }))
        .sort((a, b) => b.end - a.end)
        .slice(0, 10)
    }));

    console.log(`=== ${vp.label} ${vp.w}x${vp.h} (wall ${Date.now() - t0}ms) ===`);
    console.log('  paint events :', data.paints.map((p) => `${p.name}=${p.startTime}`).join(', '));
    console.log('  navigation   :', JSON.stringify(data.nav));
    console.log('  LCP entries  :', data.lcp.length);
    for (const e of data.lcp) {
      console.log(`     start=${e.startTime} render=${e.renderTime} size=${e.size} tag=${e.tag} src=${e.src || '-'} text=${(e.text || '-').slice(0, 40)}`);
    }
    console.log('  slowest resources (end ms):');
    for (const r of data.resources) {
      console.log(`     ${String(r.end).padStart(6)}  ${String(r.size).padStart(9)}B  ${r.type.padEnd(10)} ${r.name}`);
    }
    console.log('');

    await page.close();
  }

  await browser.close();
})();
