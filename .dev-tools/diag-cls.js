/* Identify which element causes the desktop layout shift.
 * Reports each layout-shift entry's sources with their node names and the
 * before/after rect, so the offending element can be fixed.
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
              const cs = getComputedStyle(n);
              info = n.tagName +
                (n.id ? '#' + n.id : '') +
                (n.className && n.className.toString ? '.' + n.className.toString().trim().split(/\s+/).slice(0, 3).join('.') : '') +
                ' src=' + (n.getAttribute && n.getAttribute('src') ? n.getAttribute('src').split('/').pop() : '-') +
                ' w=' + (n.getAttribute && n.getAttribute('width') || '-') +
                ' h=' + (n.getAttribute && n.getAttribute('height') || '-') +
                ' pos=' + cs.position + ' disp=' + cs.display;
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

  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 3000));

  const shifts = await page.evaluate(() => window.__shifts);
  console.log('=== layout shifts (desktop ' + W + 'x' + H + ') ===');
  if (!shifts.length) { console.log('  none recorded'); }
  for (const s of shifts) {
    console.log('  value=' + s.value.toFixed(4) + ' at ' + s.time + 'ms');
    for (const src of s.sources) {
      console.log('     ' + src.info);
      console.log('       prev=' + JSON.stringify(src.prev) + '  curr=' + JSON.stringify(src.curr));
    }
  }

  await browser.close();
})();
