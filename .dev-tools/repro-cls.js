/* Reproduce the intermittent desktop CLS spike.
 *
 * The unarchived diagnostic used `waitUntil: 'load'` instead of
 * `networkidle0`. `load` fires while the brand-field animation is still
 * running and while lazy images are still resolving, so it exercises the
 * window where a shift is most likely to appear.
 *
 * Runs the same page N times and reports every run's CLS, plus the
 * offending elements when a run exceeds the threshold.
 *
 * Usage: node .dev-tools/repro-cls.js [url] [width] [height] [runs]
 */
const puppeteer = require('puppeteer');

const BASE = process.argv[2] || 'http://127.0.0.1:8905/';
const W = Number(process.argv[3]) || 1440;
const H = Number(process.argv[4]) || 900;
const RUNS = Number(process.argv[5]) || 5;
const THRESHOLD = 0.01;

(async () => {
  const browser = await puppeteer.launch({
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    protocolTimeout: 240000
  });

  const results = [];

  for (let run = 1; run <= RUNS; run++) {
    const page = await browser.newPage();
    await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });

    await page.evaluateOnNewDocument(() => {
      window.__shifts = [];
      window.__cls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.hadRecentInput) continue;
          window.__cls += entry.value;
          window.__shifts.push({
            value: entry.value,
            time: Math.round(entry.startTime),
            sources: (entry.sources || []).map((s) => {
              const n = s.node;
              if (!n || !n.tagName) return { info: 'unattached' };
              const cs = getComputedStyle(n);
              const cls = n.className && n.className.toString
                ? n.className.toString().trim().split(/\s+/).slice(0, 3).join('.')
                : '';
              return {
                info: n.tagName + (n.id ? '#' + n.id : '') + (cls ? '.' + cls : ''),
                src: n.getAttribute && n.getAttribute('src')
                  ? n.getAttribute('src').split('/').pop()
                  : '-',
                pos: cs.position,
                prev: s.previousRect
                  ? [Math.round(s.previousRect.x), Math.round(s.previousRect.y), Math.round(s.previousRect.width), Math.round(s.previousRect.height)]
                  : null,
                curr: s.currentRect
                  ? [Math.round(s.currentRect.x), Math.round(s.currentRect.y), Math.round(s.currentRect.width), Math.round(s.currentRect.height)]
                  : null
              };
            })
          });
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });

    // The unarchived diagnostic used 'load' — keep that here so the exact
    // failing window is exercised.
    await page.goto(BASE, { waitUntil: 'load' });
    await new Promise((r) => setTimeout(r, 4000));

    const { cls, shifts } = await page.evaluate(() => ({
      cls: window.__cls,
      shifts: window.__shifts
    }));

    results.push({ run, cls, shifts });
    const flag = cls > THRESHOLD ? '  <-- SPIKE' : '';
    console.log(`run ${run}: CLS=${cls.toFixed(4)}${flag}`);

    if (cls > THRESHOLD) {
      for (const s of shifts) {
        console.log(`   shift value=${s.value.toFixed(4)} at ${s.time}ms`);
        for (const src of s.sources) {
          console.log(`     ${src.info} src=${src.src} pos=${src.pos}`);
          console.log(`       prev=${JSON.stringify(src.prev)} curr=${JSON.stringify(src.curr)}`);
        }
      }
    }

    await page.close();
  }

  const values = results.map((r) => r.cls);
  const worst = Math.max(...values);
  console.log('');
  console.log(`=== CLS summary (${W}x${H}, waitUntil:load, ${RUNS} runs) ===`);
  console.log(`  runs:  ${values.map((v) => v.toFixed(4)).join(', ')}`);
  console.log(`  min:   ${Math.min(...values).toFixed(4)}`);
  console.log(`  max:   ${worst.toFixed(4)}`);
  console.log(`  mean:  ${(values.reduce((a, b) => a + b, 0) / values.length).toFixed(4)}`);
  console.log(`  verdict: ${worst > 0.1 ? 'FAIL (> 0.1 budget)' : worst > THRESHOLD ? 'SPIKE (> ' + THRESHOLD + ')' : 'STABLE (<= ' + THRESHOLD + ')'}`);

  await browser.close();
  process.exit(worst > 0.1 ? 1 : 0);
})();
