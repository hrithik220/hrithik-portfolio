/* Confirm whether the late web-font swap causes the hero copy shift.
 *
 * `.hero__copy` moves up by 18px about 1.4s into the load, which is when
 * the async Google Fonts stylesheet finishes and the display face swaps
 * in. This measures the shift with the fonts blocked, to separate the
 * font swap from anything else.
 *
 * Usage: node .dev-tools/diag-cls-font.js [url]
 */
const puppeteer = require('puppeteer');

const BASE = process.argv[2] || 'http://127.0.0.1:8908/';

const CASES = [
  { label: 'fonts allowed', block: null },
  { label: 'fonts blocked', block: ['fonts.googleapis.com', 'fonts.gstatic.com'] }
];

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'], protocolTimeout: 240000 });

  for (const c of CASES) {
    const totals = [];
    for (let run = 1; run <= 3; run++) {
      const page = await browser.newPage();
      await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });

      if (c.block) {
        await page.setRequestInterception(true);
        page.on('request', (req) => {
          if (c.block.some((h) => req.url().includes(h))) req.abort();
          else req.continue();
        });
      }

      await page.evaluateOnNewDocument(() => {
        window.__cls = 0;
        window.__src = [];
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) {
            if (e.hadRecentInput) continue;
            window.__cls += e.value;
            window.__src.push({
              v: e.value,
              t: Math.round(e.startTime),
              nodes: (e.sources || []).map((s) => {
                const n = s.node;
                if (!n || !n.tagName) return 'unattached';
                return n.tagName + '.' + (n.className || '').toString().trim().split(/\s+/).slice(0, 2).join('.');
              })
            });
          }
        }).observe({ type: 'layout-shift', buffered: true });
      });

      await page.goto(BASE, { waitUntil: 'load' });
      await new Promise((r) => setTimeout(r, 4000));

      const m = await page.evaluate(() => ({ cls: window.__cls, src: window.__src }));
      totals.push(m.cls);
      if (run === 1) {
        console.log(`  ${c.label}: CLS=${m.cls.toFixed(4)}`);
        for (const s of m.src) {
          console.log(`     value=${s.v.toFixed(4)} at ${s.t}ms  ${s.nodes.join(', ')}`);
        }
      }
      await page.close();
    }
    console.log(`  ${c.label}: runs = ${totals.map((t) => t.toFixed(4)).join(', ')}`);
    console.log('');
  }

  await browser.close();
})();
