/* Reproduce the layout shift under the performance suite's exact conditions:
 * scroll through the whole page, then measure. The isolated runs above
 * reported 0.0003, so the shift is tied to the scroll-through or to a
 * late-loading image swapping in.
 */
const puppeteer = require('puppeteer');

const BASE = process.argv[2] || 'http://127.0.0.1:8901/';
const W = Number(process.argv[3]) || 1440;
const H = Number(process.argv[4]) || 900;

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });

  await page.evaluateOnNewDocument(() => {
    window.__shifts = [];
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (entry.hadRecentInput) continue;
        window.__shifts.push({
          value: entry.value,
          time: Math.round(entry.startTime),
          sources: (entry.sources || []).map(s => {
            const n = s.node;
            let info = 'unattached';
            if (n && n.tagName) {
              info = n.tagName +
                (n.id ? '#' + n.id : '') +
                (n.className && n.className.toString ? '.' + n.className.toString().trim().split(/\s+/).slice(0, 3).join('.') : '') +
                ' src=' + (n.getAttribute && n.getAttribute('src') ? n.getAttribute('src').split('/').pop() : '-') +
                ' w=' + (n.getAttribute && n.getAttribute('width') || '-') +
                ' h=' + (n.getAttribute && n.getAttribute('height') || '-');
            }
            return {
              info,
              prev: s.previousRect ? [Math.round(s.previousRect.x), Math.round(s.previousRect.y), Math.round(s.previousRect.width), Math.round(s.previousRect.height)] : null,
              curr: s.currentRect ? [Math.round(s.currentRect.x), Math.round(s.currentRect.y), Math.round(s.currentRect.width), Math.round(s.currentRect.height)] : null
            };
          })
        });
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });

  await page.goto(BASE, { waitUntil: process.argv[5] || 'networkidle0' });
  await new Promise(r => setTimeout(r, 1500));

  // Same scroll-through the performance script performs.
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.8;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise(r => setTimeout(r, 120));
    }
  });
  await new Promise(r => setTimeout(r, 2000));

  const shifts = await page.evaluate(() => window.__shifts);
  const total = shifts.reduce((s, x) => s + x.value, 0);
  console.log('  total CLS: ' + total.toFixed(4) + '   (entries: ' + shifts.length + ')');
  for (const s of shifts) {
    if (s.value < 0.005) continue;
    console.log('  value=' + s.value.toFixed(4) + ' at ' + s.time + 'ms');
    for (const src of s.sources) {
      console.log('     ' + src.info);
      console.log('       prev=' + JSON.stringify(src.prev) + '  curr=' + JSON.stringify(src.curr));
    }
  }

  await browser.close();
})();
