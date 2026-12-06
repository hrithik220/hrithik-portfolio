/* Closed-loop tuner for the metric-matched fallback `size-adjust`.
 *
 * The stylesheet documents how the fallback scale was derived: every text
 * node on the page is measured with the web font and again with the
 * fallback, and the median of those ratios gives the scale. The earlier
 * values were then checked against the page itself, because a median that
 * looks right on paper can still move a paragraph's line breaks.
 *
 * This script does the closed loop. For each candidate scale it measures
 * the median width ratio between the fallback and the web font across every
 * text node on the page. The winner is the scale whose median ratio is
 * closest to 1.
 *
 * Usage: node .dev-tools/tune-fallback.js [url]
 */
const puppeteer = require('puppeteer');

const BASE = process.argv[2] || 'http://127.0.0.1:8899/';

/* The fallback families and the web font each one stands in for. */
const PAIRS = [
  { web: 'Inter', fallback: 'Inter Fallback', rule: 'Inter Fallback' },
  { web: 'Newsreader', fallback: 'Newsreader Fallback', rule: 'Newsreader Fallback' },
  { web: 'JetBrains Mono', fallback: 'JetBrains Mono Fallback', rule: 'JetBrains Mono Fallback' }
];

/* Candidate scales, as percentages. The range around 100 is sampled more
 * finely than the rest: the web font and the local fallback have slightly
 * different letterform proportions, so the scale that best matches the
 * page as a whole sits a few percent away from 100, and the last
 * percent is what decides whether a paragraph keeps its line breaks. */
const CANDIDATES = [80, 82, 84, 85.63, 87, 89, 91, 93, 95, 97, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 118];

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox'],
    protocolTimeout: 300000
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await page.goto(BASE, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 2500));

  const results = await page.evaluate(async (pairs, candidates) => {
    await document.fonts.ready;

    const ctx = document.createElement('canvas').getContext('2d');
    const SIZE = 100;

    /* Collect the real text of the page, with the family and weight it
       renders in. */
    const samples = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walk.nextNode())) {
      const text = (node.textContent || '').trim();
      if (text.length < 4) continue;
      const el = node.parentElement;
      if (!el) continue;
      if (el.closest('script, style, noscript')) continue;
      const cs = getComputedStyle(el);
      samples.push({ text, weight: cs.fontWeight, family: cs.fontFamily });
    }

    const measure = (text, family, weight) => {
      ctx.font = weight + ' ' + SIZE + 'px ' + family;
      return ctx.measureText(text).width;
    };

    /* The current size-adjust of each fallback, read from the CSSOM. */
    const currentScaleFor = name => {
      for (const sheet of document.styleSheets) {
        let rules;
        try { rules = sheet.cssRules; } catch (e) { continue; }
        for (const r of rules) {
          if (r.type !== CSSRule.FONT_FACE_RULE) continue;
          if (r.style.fontFamily.replace(/["']/g, '') !== name) continue;
          const v = r.style.getPropertyValue('size-adjust');
          if (v) return parseFloat(v);
        }
      }
      return 100;
    };

    const out = {};

    for (const pair of pairs) {
      const webStack = "'" + pair.web + "'";
      const fbStack = "'" + pair.fallback + "'";

      /* The computed `font-family` is a stack of quoted names, and the
         browser quotes them with double quotes. The name may also be
         followed by a comma with no space, so the boundary has to allow
         both. Matching on the name alone would also match the fallback
         face, so the name is matched exactly as a whole token. */
      const relevant = samples.filter(s =>
        new RegExp("(^|[,\\s])['\"]?" + pair.web + "['\"]?([,\\s]|$)").test(s.family));

      if (!relevant.length) {
        out[pair.rule] = { error: 'no text nodes use ' + pair.web };
        continue;
      }

      const currentScale = currentScaleFor(pair.fallback);
      const webWidths = relevant.map(s => measure(s.text, webStack, s.weight));
      const baseFbWidths = relevant.map(s => measure(s.text, fbStack, s.weight));

      const rows = [];
      for (const scale of candidates) {
        const ratios = [];
        for (let i = 0; i < relevant.length; i++) {
          if (!webWidths[i] || !baseFbWidths[i]) continue;
          /* baseFbWidths already includes currentScale; rescale to the
             candidate before comparing. */
          const scaledFb = baseFbWidths[i] * (scale / currentScale);
          ratios.push(webWidths[i] / scaledFb);
        }
        ratios.sort((a, b) => a - b);
        const median = ratios.length ? ratios[Math.floor(ratios.length / 2)] : NaN;
        rows.push({ scale, median: Math.round(median * 10000) / 10000 });
      }

      out[pair.rule] = { rows, currentScale, count: relevant.length };
    }

    return out;
  }, PAIRS, CANDIDATES);

  for (const pair of PAIRS) {
    const r = results[pair.rule];
    console.log('\n=== ' + pair.rule + ' (currently ' + r.currentScale + '%) ===');
    if (r.error) { console.log('  ' + r.error); continue; }
    console.log('  text nodes: ' + r.count);
    let best = null;
    for (const row of r.rows) {
      const off = Math.abs(row.median - 1);
      if (!best || off < best.off) best = { row, off };
      console.log('  size-adjust ' + String(row.scale).padStart(6) + '%   median ratio ' + row.median.toFixed(4) +
        (off < 0.005 ? '   <-- within 0.5%' : ''));
    }
    console.log('  -> best: ' + best.row.scale + '% (median ratio ' + best.row.median.toFixed(4) + ')');
  }

  await browser.close();
})();
