/* Identify which reveal targets never get the `is-in` class.
 *
 * The behaviour suite reported "1 still transparent" after a full
 * scroll-through. This names the element so the root cause can be fixed.
 *
 * Usage: node .dev-tools/diag-stuck-reveal.js [url] [width] [height]
 */
const puppeteer = require('puppeteer');

const BASE = process.argv[2] || 'http://127.0.0.1:8905/';
const W = Number(process.argv[3]) || 1440;
const H = Number(process.argv[4]) || 900;

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'], protocolTimeout: 180000 });
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });

  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await new Promise((r) => setTimeout(r, 800));

  // Scroll the whole page in viewport-sized steps so every target passes
  // through the observer's root.
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.6;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 90));
    }
    window.scrollTo(0, document.body.scrollHeight);
    await new Promise((r) => setTimeout(r, 400));
  });
  await new Promise((r) => setTimeout(r, 1500));

  const report = await page.evaluate(() => {
    const sel = '.rv, [data-reveal], .lines__row, .rv--shot';
    const all = Array.from(document.querySelectorAll(sel));
    const stuck = all.filter((el) => !el.classList.contains('is-in'));

    return {
      total: all.length,
      stuck: stuck.map((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return {
          tag: el.tagName,
          id: el.id || '-',
          cls: el.className.toString().trim().split(/\s+/).join('.'),
          opacity: cs.opacity,
          visibility: cs.visibility,
          display: cs.display,
          height: Math.round(r.height),
          width: Math.round(r.width),
          top: Math.round(r.top + window.scrollY),
          text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 90)
        };
      })
    };
  });

  console.log(`=== reveal targets: ${report.total} total, ${report.stuck.length} stuck ===`);
  for (const s of report.stuck) {
    console.log(`  <${s.tag} id="${s.id}" class="${s.cls}">`);
    console.log(`     opacity=${s.opacity} visibility=${s.visibility} display=${s.display}`);
    console.log(`     rect: ${s.width}x${s.height} at y=${s.top}`);
    console.log(`     text: ${s.text}`);
  }
  if (!report.stuck.length) console.log('  nothing stuck — all revealed');

  await browser.close();
})();
