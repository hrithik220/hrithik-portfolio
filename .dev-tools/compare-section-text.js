/* Compares the rendered text of one section between two builds.

   The pixel diff showed differences in the research section, but the
   markup is identical. This reads the rendered text and the geometry
   of every text element in the section from both builds, so it is
   clear whether the text moved, changed, or is only rendering
   differently. */
const puppeteer = require('puppeteer');

const A = process.argv[2] || 'http://127.0.0.1:8902/';
const B = process.argv[3] || 'http://127.0.0.1:8899/';
const SECTION = process.argv[4] || 'research';

async function read(browser, url) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: 'networkidle0' });
  await page.evaluate(async () => {
    const step = Math.round(window.innerHeight * 0.6);
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => requestAnimationFrame(r));
    }
    window.scrollTo(0, 0);
  });
  await new Promise((r) => setTimeout(r, 1200));

  const data = await page.evaluate((id) => {
    const sec = document.getElementById(id);
    const sr = sec.getBoundingClientRect();
    const out = [];
    sec.querySelectorAll('*').forEach((el) => {
      const t = (el.textContent || '').trim();
      if (!t) return;
      if (el.children.length) return; /* leaf text only */
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      out.push({
        tag: el.tagName.toLowerCase(),
        cls: String(el.className || '').split(/\s+/)[0],
        text: t.slice(0, 60),
        /* The position relative to the section. A section that sits
         * further up the page because the section above it got
         * shorter has the same layout, so the absolute position is
         * not the thing to compare. */
        dx: +(r.left - sr.left).toFixed(2),
        dy: +(r.top - sr.top).toFixed(2),
        w: +r.width.toFixed(2),
        h: +r.height.toFixed(2),
        size: cs.fontSize,
        weight: cs.fontWeight,
        family: cs.fontFamily.slice(0, 40),
        tracking: cs.letterSpacing,
        lh: cs.lineHeight,
        opacity: cs.opacity,
        color: cs.color
      });
    });
    return out;
  }, SECTION);

  await page.close();
  return data;
}

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  try {
    const a = await read(browser, A);
    const b = await read(browser, B);
    console.log(`=== ${SECTION}: ${a.length} leaf text elements on A, ${b.length} on B ===`);

    const max = Math.max(a.length, b.length);
    let diffs = 0;
    for (let i = 0; i < max; i++) {
      const x = a[i];
      const y = b[i];
      if (!x || !y) {
        console.log(`  [${i}] MISSING on one side`);
        diffs++;
        continue;
      }
      const changed = [];
      if (x.text !== y.text) changed.push(`text "${x.text}" -> "${y.text}"`);
      if (x.dx !== y.dx || x.dy !== y.dy) changed.push(`pos ${x.dx},${x.dy} -> ${y.dx},${y.dy}`);
      if (x.w !== y.w || x.h !== y.h) changed.push(`size ${x.w}x${x.h} -> ${y.w}x${y.h}`);
      if (x.size !== y.size) changed.push(`font ${x.size} -> ${y.size}`);
      if (x.family !== y.family) changed.push(`family ${x.family} -> ${y.family}`);
      if (x.tracking !== y.tracking) changed.push(`tracking ${x.tracking} -> ${y.tracking}`);
      if (x.opacity !== y.opacity) changed.push(`opacity ${x.opacity} -> ${y.opacity}`);
      if (x.color !== y.color) changed.push(`color ${x.color} -> ${y.color}`);
      if (changed.length) {
        diffs++;
        console.log(`  [${i}] .${x.cls}: ${changed.join(' | ')}`);
      }
    }
    console.log(diffs === 0 ? '  NO GEOMETRY OR TEXT DIFFERENCES' : `  ${diffs} differing elements`);
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
