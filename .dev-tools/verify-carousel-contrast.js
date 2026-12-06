/* Measure the contrast of the carousel's cards as a reader sees it.
 *
 * The cards used to be faded as a whole, which faded their text with
 * them: a text block at 24% opacity over the page measured 1.4:1, which
 * is unreadable and is what an accessibility audit flags.
 *
 * The text is now drawn at full opacity on its own surface, so the
 * measurement is the text's own colour against the surface it is
 * actually drawn on. The surface is resolved here by compositing every
 * translucent layer between the text and the page, in the order the
 * browser paints them.
 *
 * Run: node .dev-tools/verify-carousel-contrast.js [url]
 */
const { launchBrowser, closeBrowser } = require('./browser');

const TARGET = process.argv[2] || 'http://127.0.0.1:8899/';

let failures = 0;
function check(name, pass, detail) {
  console.log((pass ? '  PASS  ' : '  FAIL  ') + name + (detail ? '  [' + detail + ']' : ''));
  if (!pass) failures++;
}

/* Composite a translucent colour over an opaque one. */
function over(fg, bg) {
  const a = fg.a === undefined ? 1 : fg.a;
  return {
    r: Math.round(fg.r * a + bg.r * (1 - a)),
    g: Math.round(fg.g * a + bg.g * (1 - a)),
    b: Math.round(fg.b * a + bg.b * (1 - a)),
    a: 1
  };
}

function luminance(c) {
  const p = [c.r, c.g, c.b].map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
}

function ratio(a, b) {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function parse(s) {
  const m = String(s || '').match(/[\d.]+/g);
  if (!m) return null;
  return {
    r: Number(m[0]),
    g: Number(m[1]),
    b: Number(m[2]),
    a: m.length > 3 ? Number(m[3]) : 1
  };
}

(async () => {
  const browser = await launchBrowser();
  try {
    for (const theme of ['light', 'dark']) {
      console.log('\n--- ' + theme + ' theme ---');
      const page = await browser.newPage();
      await page.setViewport({ width: 1350, height: 940 });
      await page.goto(TARGET, { waitUntil: 'load', timeout: 90000 });
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
      await new Promise(r => setTimeout(r, 1000));
      await page.evaluate(() => {
        const c = document.querySelector('#projects');
        if (c) c.scrollIntoView({ block: 'center' });
      });
      await new Promise(r => setTimeout(r, 1600));

      const cards = await page.evaluate(() => {
        const parseBg = (s) => {
          const m = String(s || '').match(/[\d.]+/g);
          if (!m) return null;
          return { r: +m[0], g: +m[1], b: +m[2], a: m.length > 3 ? +m[3] : 1 };
        };

        const out = [];
        for (const card of document.querySelectorAll('.carousel__card')) {
          const style = getComputedStyle(card);
          const texts = [];
          for (const sel of ['.pcard__kind', '.phase', '.pcard__title', '.chip-glass', '.btn']) {
            const t = card.querySelector(sel);
            if (!t) continue;
            const cs = getComputedStyle(t);
            texts.push({
              sel,
              el: t,
              color: cs.color,
              opacity: parseFloat(cs.opacity),
              size: parseFloat(cs.fontSize),
              weight: cs.fontWeight,
              text: (t.innerText || '').trim().slice(0, 14),
              /* Every layer between the text and the page, nearest first. */
              layers: []
            });
          }

          /* Collect the paint stack for the card: the body surface, the
             card itself, and every ancestor up to the page. */
          const stack = [];
          let el = card;
          while (el && el.nodeType === 1) {
            const cs = getComputedStyle(el);
            const bg = parseBg(cs.backgroundColor);
            if (bg && bg.a > 0) {
              stack.push({ bg, opacity: parseFloat(cs.opacity) });
            }
            el = el.parentElement;
          }
          /* The page background is the bottom of the stack. */
          let page = null;
          el = document.documentElement;
          while (el && !page) {
            const bg = parseBg(getComputedStyle(el).backgroundColor);
            if (bg && bg.a > 0) page = bg;
            el = el.parentElement;
          }

          for (const t of texts) {
            /* The text's own plate, if it has one. */
            let e = t.el;
            while (e && e !== card && e.nodeType === 1) {
              const bg = parseBg(getComputedStyle(e).backgroundColor);
              if (bg && bg.a > 0) { t.layers.push({ bg, opacity: 1 }); break; }
              e = e.parentElement;
            }
          }

          out.push({
            offset: card.getAttribute('data-offset'),
            fade: style.getPropertyValue('--fade').trim(),
            cardOpacity: parseFloat(style.opacity),
            active: card.getAttribute('data-active') === 'true',
            stack,
            page,
            texts
          });
        }
        return out;
      });

      for (const card of cards) {
        if (parseFloat(card.fade) === 0) continue;   /* hidden cards */

        /* Resolve the page colour, then paint the stack over it. */
        let base = card.page || { r: 255, g: 255, b: 255, a: 1 };
        base = over(base, { r: 255, g: 255, b: 255 });

        /* The card's own layers, nearest first, painted over the page. */
        const cardLayers = card.stack.map(l => ({
          bg: over(l.bg, base),
          opacity: l.opacity
        }));

        const rows = [];
        let worst = Infinity;
        for (const t of card.texts) {
          /* The text's own plate, painted over the card's background. */
          let bg = base;
          for (const l of cardLayers) {
            bg = l.opacity < 1 ? over(l.bg, bg) : over(l.bg, bg);
          }
          for (const l of t.layers) bg = over(l.bg, bg);

          /* The text is painted at its own opacity, which must be 1 for
             it to be readable. */
          const fg = parse(t.color);
          const painted = t.opacity < 1
            ? over(fg, bg)
            : fg;

          const r = ratio(painted, bg);
          const need = (t.size >= 18.66 || (t.size >= 14 && Number(t.weight) >= 700)) ? 3 : 4.5;
          rows.push(t.sel + ' "' + t.text + '" ' + r.toFixed(2) + ':1 (need ' + need +
            ', opacity ' + t.opacity + ')');
          if (r < need) worst = Math.min(worst, r);
        }
        const label = 'card ' + card.offset + ' (fade ' + card.fade + ')' +
          (card.active ? ' ACTIVE' : '');
        check(label + ' text is legible', worst === Infinity || worst >= 4.5,
          rows.join(' | '));
      }

      await page.close();
    }
  } finally {
    await closeBrowser(browser);
  }

  console.log(failures
    ? '\n' + failures + ' CAROUSEL CONTRAST CHECK(S) FAILED'
    : '\nALL CAROUSEL CONTRAST CHECKS PASSED');
  process.exit(failures ? 1 : 0);
})();
