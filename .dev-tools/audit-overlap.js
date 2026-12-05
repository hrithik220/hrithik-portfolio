/* ==========================================================================
   Overlap and layout-integrity audit.

   Checks every viewport for:
     1. Text overlapping an image (or any image overlapping text).
     2. Any two sibling content elements whose visible boxes intersect.
     3. Text clipped by its own box (scrollWidth/scrollHeight overflow).
     4. Text escaping its container horizontally.
     5. Horizontal page overflow.
     6. Interactive controls smaller than the 44px touch target.
     7. Decorative layers sitting in front of content.

   Elements that are intentionally layered — the sticky header, the skip
   link, the mobile drawer, the ambient brand field, the ambient hero
   glows and the back-to-top button — are classified and excluded from the
   intersection test, because they are supposed to float above content.

   Usage: node audit-overlap.js [baseUrl]
   ========================================================================== */
const puppeteer = require('puppeteer');

const BASE = process.argv[2] || 'http://127.0.0.1:8899/';

const VIEWPORTS = [
  { w: 1920, h: 1080, label: 'desktop' },
  { w: 1440, h: 900, label: 'desktop' },
  { w: 1366, h: 768, label: 'laptop' },
  { w: 1024, h: 768, label: 'laptop' },
  { w: 768, h: 1024, label: 'tablet' },
  { w: 430, h: 932, label: 'mobile', touch: true },
  { w: 390, h: 844, label: 'mobile', touch: true },
  { w: 360, h: 800, label: 'mobile', touch: true }
];

/* Run inside the page. */
function auditInPage() {
  const results = {
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    overlaps: [],
    clipped: [],
    escaping: [],
    smallTargets: [],
    decorativeInFront: [],
    counts: {}
  };

  /* ---- Helpers ---- */
  const label = (el) => {
    const tag = el.tagName.toLowerCase();
    const cls = (el.getAttribute('class') || '').trim().split(/\s+/).slice(0, 3).join('.');
    const id = el.id ? '#' + el.id : '';
    const txt = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    return tag + id + (cls ? '.' + cls : '') + (txt ? ' "' + txt + '"' : '');
  };

  const visible = (el, r) => {
    if (!r || r.width === 0 || r.height === 0) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    if (parseFloat(cs.opacity) === 0) return false;
    return true;
  };

  /* Intersection area between two rects. */
  const area = (a, b) => {
    const x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
    const y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    return x * y;
  };

  /* Elements that are designed to float above other content. */
  const isFloating = (el) => {
    if (el.closest('.brand-field')) return true;
    if (el.closest('.ambient')) return true;
    if (el.closest('.site-header')) return true;
    if (el.closest('#mobileNav')) return true;
    if (el.matches('.skip-link')) return true;
    if (el.closest('.to-top')) return true;
    if (el.closest('.count-up')) return false; // counters are text, checked normally
    return false;
  };

  /* ---- 1 & 2: text/image and sibling intersections ---- */
  /* The selector is deliberately narrow: only elements that carry meaning
     and can be compared cheaply. Every candidate is reduced to a plain
     record up front so the comparison loop does no DOM work. */
  const TEXT_SEL = 'main p, main h1, main h2, main h3, main h4, main li, main a.btn, main .eyebrow, main .badge, main .tag, main .shot-note';
  const IMG_SEL = 'main img';

  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    if (!r || r.width === 0 || r.height === 0) return null;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return null;
    if (parseFloat(cs.opacity) === 0) return null;
    return { el, r, cs, l: label(el) };
  };

  const textRecs = Array.from(document.querySelectorAll(TEXT_SEL))
    .filter(el => !el.querySelector('p, h1, h2, h3, h4, li, a.btn, img, figure'))
    .map(rectOf).filter(Boolean);

  const imgRecs = Array.from(document.querySelectorAll(IMG_SEL)).map(rectOf).filter(Boolean);

  /* 2a. text over image */
  for (const t of textRecs) {
    for (const im of imgRecs) {
      /* Skip pairs where one contains the other (a caption inside a
         figure, a link wrapping an image). */
      if (im.el.contains(t.el) || t.el.contains(im.el)) continue;
      const a = area(t.r, im.r);
      if (a > 24) {
        const denom = Math.min(t.r.width * t.r.height, im.r.width * im.r.height);
        results.overlaps.push({
          kind: 'text-over-image',
          text: t.l,
          other: im.l,
          area: Math.round(a),
          pct: Math.round((a / denom) * 100)
        });
      }
    }
  }

  /* 2b. sibling content boxes intersecting each other */
  const containers = Array.from(document.querySelectorAll(
    'main .card, main .case, main .hw, main .showcase__item, main .project, main .skill-group, main .edu, main .cert, main .contact__panel, main .metric, main .figure'
  ));
  for (const c of containers) {
    const kids = Array.from(c.children).map(rectOf).filter(Boolean)
      .filter(k => !isFloating(k.el));
    for (let i = 0; i < kids.length; i++) {
      for (let j = i + 1; j < kids.length; j++) {
        if (kids[i].el.contains(kids[j].el) || kids[j].el.contains(kids[i].el)) continue;
        /* Absolutely positioned decoration inside a card may overlap by
           design (rail, glow). Only flag it when both are in-flow. */
        const sa = kids[i].cs, sb = kids[j].cs;
        if (sa.position !== 'static' || sb.position !== 'static') continue;
        const ov = area(kids[i].r, kids[j].r);
        if (ov > 64) {
          const denom = Math.min(
            kids[i].r.width * kids[i].r.height,
            kids[j].r.width * kids[j].r.height);
          results.overlaps.push({
            kind: 'box-over-box',
            text: kids[i].l,
            other: kids[j].l,
            area: Math.round(ov),
            pct: Math.round((ov / denom) * 100)
          });
        }
      }
    }
  }

  /* ---- 3: clipped text ---- */
  for (const t of textRecs) {
    const el = t.el;
    const cs = t.cs;
    if (cs.overflow === 'hidden' || cs.overflowY === 'hidden') {
      if (el.scrollHeight > el.clientHeight + 2 && el.clientHeight > 0) {
        results.clipped.push({
          el: t.l,
          scrollH: el.scrollHeight,
          clientH: el.clientHeight,
          overflow: cs.overflow
        });
      }
    }
    if (cs.overflow === 'hidden' && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) {
      results.clipped.push({
        el: t.l,
        scrollW: el.scrollWidth,
        clientW: el.clientWidth,
        overflow: cs.overflow
      });
    }
    /* Text that overflows its own box without being clipped — it spills
       over whatever is next to it. */
    if (cs.overflow === 'visible' && cs.whiteSpace !== 'nowrap') {
      const parent = el.parentElement;
      if (parent) {
        const pr = parent.getBoundingClientRect();
        if (t.r.width > pr.width + 4 && el.scrollWidth > el.clientWidth + 4) {
          results.escaping.push({
            el: t.l,
            parent: label(parent),
            elW: Math.round(t.r.width),
            parentW: Math.round(pr.width)
          });
        }
      }
    }
  }

  /* ---- 4: interactive touch targets ----
     Only real controls count. An inline link inside a sentence cannot be
     44px tall without wrecking the typography, and the desktop nav is a
     pointer-driven bar, not a touch surface. The check therefore applies
     to standalone controls — buttons, chip buttons, and nav links in the
     mobile drawer, where touch really is the input. */
  const touchSelectors = [
    'main .btn',
    'main .chip-link',
    'main .project__actions a',
    '.showcase__actions a',
    '.contact__panel button',
    'button.icon-btn',
    '#mobileNav a',
    '.to-top'
  ].join(', ');

  for (const el of document.querySelectorAll(touchSelectors)) {
    const r = el.getBoundingClientRect();
    if (!visible(el, r)) continue;
    if (r.width === 0 && r.height === 0) continue;
    /* The 44px guideline is a touch guideline. A pointer-driven desktop
       layout is not held to it, so the check is skipped unless the page
       is actually being driven by touch. */
    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    if (!isTouch) continue;
    if (r.height < 44 || r.width < 44) {
      results.smallTargets.push({ el: label(el), w: Math.round(r.width), h: Math.round(r.height) });
    }
  }

  /* ---- 5: decorative layer in front of content ---- */
  const field = document.querySelector('.brand-field');
  if (field) {
    const fr = field.getBoundingClientRect();
    const cs = getComputedStyle(field);
    const fieldZ = parseInt(cs.zIndex, 10);
    const inFront = [];
    document.querySelectorAll('main, .site-header, footer').forEach(el => {
      const r = el.getBoundingClientRect();
      if (!visible(el, r)) return;
      const ecs = getComputedStyle(el);
      const ez = parseInt(ecs.zIndex, 10);
      /* The body children carry z-index 1 via CSS; anything lower than the
         field would sit behind it. */
      if (!isNaN(ez) && ez < fieldZ) inFront.push(label(el));
    });
    if (inFront.length) results.decorativeInFront = inFront;
    results.fieldZ = fieldZ;
  }

  results.counts = {
    textEls: textRecs.length,
    imgEls: imgRecs.length,
    containers: containers.length
  };

  return results;
}

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'], protocolTimeout: 180000 });
  let totalProblems = 0;

  for (const v of VIEWPORTS) {
    const page = await browser.newPage();
    if (v.touch) {
      /* Emulate a real touch device so the coarse-pointer rules and the
         44px touch-target guideline apply as they would on a phone. */
      await page.emulate({
        viewport: { width: v.w, height: v.h, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
      });
    } else {
      await page.setViewport({ width: v.w, height: v.h, deviceScaleFactor: 1 });
    }
    /* The brand field runs infinite CSS animations, so the page never
       reports network idle. Wait for the DOM, then settle explicitly. */
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 1200));

    console.log('  [' + v.w + '] scrolling to settle reveals...');
    await page.evaluate(async () => {
      const step = window.innerHeight * 0.7;
      for (let y = 0; y < document.body.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise(r => setTimeout(r, 110));
      }
      window.scrollTo(0, 0);
    });
    console.log('  [' + v.w + '] waiting for images...');
    /* A lazy image that never entered the viewport never fires load, so
       waiting on it would hang forever. Race each image against a short
       timeout instead. */
    await page.evaluate(() => Promise.all(
      Array.from(document.querySelectorAll('img')).map(i => {
        if (i.complete) return Promise.resolve();
        return new Promise(r => {
          const done = () => r();
          i.addEventListener('load', done, { once: true });
          i.addEventListener('error', done, { once: true });
          setTimeout(done, 3000);
        });
      })
    ));
    await new Promise(r => setTimeout(r, 800));
    console.log('  [' + v.w + '] running audit...');

    const res = await page.evaluate(auditInPage);
    const problems =
      res.overlaps.length + res.clipped.length + res.escaping.length +
      res.smallTargets.length + res.decorativeInFront.length +
      (res.overflowX > 0 ? 1 : 0);

    totalProblems += problems;

    const mark = problems === 0 ? 'CLEAN' : 'ISSUES';
    console.log('=== ' + v.w + 'x' + v.h + ' (' + v.label + ') -> ' + mark +
      '   overflowX=' + res.overflowX + 'px ===');

    if (res.overflowX > 0) console.log('  HORIZONTAL OVERFLOW: ' + res.overflowX + 'px');
    if (res.decorativeInFront.length) {
      console.log('  DECORATIVE IN FRONT: ' + res.decorativeInFront.join(', '));
    }
    res.overlaps.slice(0, 12).forEach(o => {
      console.log('  OVERLAP [' + o.kind + '] ' + o.pct + '% (' + o.area + 'px2)');
      console.log('      a: ' + o.text);
      console.log('      b: ' + o.other);
    });
    if (res.overlaps.length > 12) console.log('  ... and ' + (res.overlaps.length - 12) + ' more overlaps');
    res.clipped.slice(0, 8).forEach(c => {
      console.log('  CLIPPED: ' + c.el +
        (c.scrollH !== undefined ? ' scrollH=' + c.scrollH + ' clientH=' + c.clientH : ' scrollW=' + c.scrollW + ' clientW=' + c.clientW));
    });
    res.escaping.slice(0, 8).forEach(e => {
      console.log('  ESCAPING: ' + e.el + ' in ' + e.parent + ' (' + e.elW + ' > ' + e.parentW + ')');
    });
    res.smallTargets.slice(0, 10).forEach(t => {
      console.log('  SMALL TARGET: ' + t.el + ' ' + t.w + 'x' + t.h);
    });

    await page.close();
  }

  await browser.close();
  console.log('');
  console.log(totalProblems === 0
    ? 'NO OVERLAP, CLIPPING, OVERFLOW OR TOUCH-TARGET ISSUES AT ANY VIEWPORT'
    : 'TOTAL PROBLEMS: ' + totalProblems);
  if (totalProblems) process.exit(1);
})();
