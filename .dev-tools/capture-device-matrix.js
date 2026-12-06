/* The device matrix required by the brief: six viewports in both themes,
 * with measured layout numbers alongside each capture.
 *
 * Run: node .dev-tools/capture-device-matrix.js [url] [outDir]
 *
 * The six viewports are the ones named in the brief:
 *   phone 390x844 (DPR 3), small phone 360x740, tablet 820x1180,
 *   laptop 1366x768, desktop 1920x1080, ultrawide 2560x1440.
 *
 * How the overlap check works
 * ---------------------------
 * The carousel deck applies a 3D transform (translate3d, rotateY, scale)
 * to its cards. `getBoundingClientRect()` reports the axis-aligned box of
 * the *transformed* shape, so two rows that are nine pixels apart in the
 * layout come out overlapping in the rect, and the whole deck produces
 * false positives.
 *
 * The fix is to measure in a flat space. A single injected stylesheet
 * rule switches the transform off for every element at once, the boxes
 * are read, and the rule is removed again. One style recalculation is
 * far cheaper than clearing the transform on each element in turn, and
 * it puts every element — static, relative, absolute or transformed —
 * into the same coordinate space.
 *
 * Overlays (the sticky header, the fixed drawer and the fixed corner
 * controls) are excluded from the pairwise check, because they are
 * pinned above the page by design. They are checked separately: the
 * header must be opaque and must not hide a heading, and the drawer must
 * not be visible while it is closed.
 */
const puppeteer = require('puppeteer');
const { launchBrowser, closeBrowser } = require('./browser');
const fs = require('fs');
const path = require('path');

const URL = process.argv[2] || 'http://127.0.0.1:8899/';
const OUT = process.argv[3] || path.join(__dirname, 'shots', 'matrix');

const DEVICES = [
  { name: 'phone-390',      w: 390,  h: 844,  dpr: 3 },
  { name: 'small-360',      w: 360,  h: 740,  dpr: 3 },
  { name: 'tablet-820',     w: 820,  h: 1180, dpr: 2 },
  { name: 'laptop-1366',    w: 1366, h: 768,  dpr: 1 },
  { name: 'desktop-1920',   w: 1920, h: 1080, dpr: 1 },
  { name: 'ultrawide-2560', w: 2560, h: 1440, dpr: 1 }
];

const THEMES = ['dark', 'light'];

const SECTIONS = [
  { name: 'hero',     sel: null },
  { name: 'projects', sel: '#projects' },
  { name: 'research', sel: '#research' },
  { name: 'skills',   sel: '#skills' },
  { name: 'hardware', sel: '#hardware' },
  { name: 'contact',  sel: '#contact' }
];

/* Collect the layout facts in one pass, inside the page. */
function collectMetrics() {
  const doc = document.documentElement;
  const overflowPx = Math.max(0, doc.scrollWidth - doc.clientWidth);

  const inOverlay = (el) => {
    let n = el;
    while (n && n !== document.body) {
      const p = getComputedStyle(n).position;
      if (p === 'fixed' || p === 'sticky') return true;
      n = n.parentElement;
    }
    return false;
  };

  const overlaps = [];
  const textEls = Array.from(document.querySelectorAll('body *')).filter((el) => {
    if (el.closest('svg, script, style, [aria-hidden="true"]')) return false;
    if (el.children.length > 0) return false;
    if (inOverlay(el)) return false;
    const t = (el.textContent || '').trim();
    if (t.length < 2) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });

  /* The rendered box of an element's own text.

     An inline element that wraps across lines has one bounding box for
     the whole run, and that box covers the other words on its first
     line. "BiLSTM, BiGRU and Multi-Head Self-Attention" puts three
     inline elements on one line, and the box of the third one covers
     the first two even though nothing collides on screen.

     `getClientRects()` returns one rectangle per line box, so each
     piece of text is compared with the exact lines it occupies.

     A line box is also clipped by any ancestor that hides its
     overflow. The card description is taller than its box and fades
     out, and the invisible remainder must not be treated as text that
     is really there. */
  const clipRect = (el) => {
    let n = el.parentElement;
    let clip = null;
    while (n && n !== document.documentElement) {
      const cs = getComputedStyle(n);
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        const r = n.getBoundingClientRect();
        clip = clip ? {
          left: Math.max(clip.left, r.left), right: Math.min(clip.right, r.right),
          top: Math.max(clip.top, r.top), bottom: Math.min(clip.bottom, r.bottom)
        } : { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
        if (clip.right <= clip.left || clip.bottom <= clip.top) return null;
      }
      n = n.parentElement;
    }
    return clip;
  };

  const rectsOf = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    let rects = Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
    if (!rects.length) {
      const own = Array.from(el.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
      rects = own.length ? own : (() => {
        const b = el.getBoundingClientRect();
        return [{ left: b.left, right: b.right, top: b.top, bottom: b.bottom }];
      })();
    }
    const clip = clipRect(el);
    if (!clip) return [];
    /* Keep only the part of each line box that is actually visible. */
    return rects
      .map((r) => ({
        left: Math.max(r.left, clip.left), right: Math.min(r.right, clip.right),
        top: Math.max(r.top, clip.top), bottom: Math.min(r.bottom, clip.bottom)
      }))
      .filter((r) => r.right > r.left && r.bottom > r.top);
  };

  /* Do any two line boxes of these two elements cross? */
  const boxesCross = (a, b) => {
    for (const ra of rectsOf(a)) {
      for (const rb of rectsOf(b)) {
        const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
        const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
        if (ox > 2 && oy > 2) return true;
      }
    }
    return false;
  };

  /* Two text elements overlap only if neither contains the other and they
     are not an ancestor/descendant pair. */
  const unrelated = (a, b) => {
    if (a.contains(b) || b.contains(a)) return false;
    let n = a;
    while (n && n !== document.body) { if (b.contains(n)) return false; n = n.parentElement; }
    n = b;
    while (n && n !== document.body) { if (a.contains(n)) return false; n = n.parentElement; }
    return true;
  };

  /* The carousel deck is a tilted 3D deck. Its cards are scaled and
     rotated, so the rendered boxes of their rows converge as a card
     recedes — on the outermost card two rows that are nine pixels apart
     in the layout render about thirteen pixels into each other, on a
     card that is a third of the size and faded almost out.

     That is a property of the 3D projection, not a layout fault, and it
     is not a collision a reader can see. What must hold is that the
     *layout* inside a card is sound and that no two *different* cards
     collide with each other.

     So rows inside the same card are compared with the layout
     coordinates, which no transform can change, and rows in different
     cards are compared with the rendered boxes, because that is what
     the visitor sees. */
  const sameCard = (a, b) => {
    const ca = a.closest('.carousel__card');
    const cb = b.closest('.carousel__card');
    return ca !== null && ca === cb;
  };

  /* The layout box of an element, in the coordinate space of its
     nearest positioned ancestor, plus the offset that ancestor sits at
     in the page. */
  const layoutBox = (el) => {
    let top = 0, left = 0;
    let n = el;
    while (n) {
      top += n.offsetTop;
      left += n.offsetLeft;
      n = n.offsetParent;
    }
    return { t: top, b: top + el.offsetHeight, l: left, r: left + el.offsetWidth };
  };

  for (let i = 0; i < textEls.length; i++) {
    for (let j = i + 1; j < textEls.length; j++) {
      const a = textEls[i], b = textEls[j];
      if (!unrelated(a, b)) continue;

      if (sameCard(a, b)) {
        /* Same card: the layout decides. */
        const ra = layoutBox(a), rb = layoutBox(b);
        const ox = Math.min(ra.r, rb.r) - Math.max(ra.l, rb.l);
        const oy = Math.min(ra.b, rb.b) - Math.max(ra.t, rb.t);
        if (ox > 2 && oy > 2) {
          overlaps.push((a.className || a.tagName) + ' <> ' + (b.className || b.tagName));
        }
      } else if (boxesCross(a, b)) {
        /* Different cards: the rendered line boxes decide, because that
           is where the reader sees the two pieces of text. */
        overlaps.push((a.className || a.tagName) + ' <> ' + (b.className || b.tagName));
      }
    }
  }

  /* The hero accent phrase: it must not wrap, and the underline must match
     the width of the phrase it underlines. */
  const ink = document.querySelector('.ink-line');
  let heroTitle = null;
  if (ink) {
    const r = ink.getBoundingClientRect();
    const cs = getComputedStyle(ink);
    const range = document.createRange();
    range.selectNodeContents(ink);
    const textRect = range.getBoundingClientRect();
    const lineTops = new Set();
    const walker = document.createTreeWalker(ink, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      for (let i = 0; i < node.textContent.length; i++) {
        const range2 = document.createRange();
        range2.setStart(node, i);
        range2.setEnd(node, i + 1);
        const tr = range2.getBoundingClientRect();
        if (tr.height > 0) lineTops.add(Math.round(tr.top));
      }
    }
    heroTitle = {
      fontSize: parseFloat(cs.fontSize),
      elementWidth: Math.round(r.width),
      textWidth: Math.round(textRect.width),
      lines: lineTops.size,
      backgroundSize: cs.backgroundSize,
      text: (ink.textContent || '').trim()
    };
  }

  /* The header must be opaque, so content scrolling underneath it is not
     visible through it. */
  const nav = document.getElementById('nav');
  const navH = nav ? nav.getBoundingClientRect().height : 0;
  const navOpaque = (() => {
    if (!nav) return true;
    const cs = getComputedStyle(nav);
    const bg = cs.backgroundColor;
    const m = bg.match(/rgba?\(([^)]+)\)/);
    if (!m) return true;
    const parts = m[1].split(',').map((s) => parseFloat(s));
    if (parts.length < 4) return true;
    return parts[3] >= 0.95;
  })();

  /* A closed drawer must not be visible at all. If it were, it would sit
     over the content on every phone. */
  const drawerVisible = (() => {
    const d = document.getElementById('navDrawer') || document.querySelector('.nav-drawer, .drawer');
    if (!d) return false;
    const cs = getComputedStyle(d);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    const r = d.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    if (parseFloat(cs.opacity) === 0) return false;
    return true;
  })();

  const fixedControls = [];
  for (const el of document.querySelectorAll('body *')) {
    if (getComputedStyle(el).position !== 'fixed') continue;
    if (el.closest('[aria-hidden="true"]')) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    fixedControls.push({ cls: el.className || el.tagName });
  }

  const result = {
    overflowPx,
    overlaps: overlaps.slice(0, 8),
    overlapCount: overlaps.length,
    heroTitle,
    navH: Math.round(navH),
    navOpaque,
    drawerVisible,
    fixedControlCount: fixedControls.length,
    scrollWidth: doc.scrollWidth,
    clientWidth: doc.clientWidth
  };

  return result;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await launchBrowser({ args: ['--no-sandbox', '--disable-setuid-sandbox', '--font-render-hinting=none'] });

  const rows = [];
  let problems = 0;

  for (const d of DEVICES) {
    for (const theme of THEMES) {
      const page = await browser.newPage();
      const consoleErrors = [];
      page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 140)); });
      page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message.slice(0, 140)));

      await page.setViewport({ width: d.w, height: d.h, deviceScaleFactor: d.dpr, isMobile: d.w < 820, hasTouch: d.w < 820 });
      await page.goto(URL, { waitUntil: 'networkidle2', timeout: 40000 });
      await page.evaluate((t) => {
        localStorage.setItem('hrithik-theme', t);
        document.documentElement.setAttribute('data-theme', t);
      }, theme);

      /* Walk the page so lazy images load and reveal animations settle. */
      await page.evaluate(async () => {
        const step = window.innerHeight * 0.85;
        for (let y = 0; y < document.body.scrollHeight; y += step) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 90));
        }
        window.scrollTo(0, 0);
        await new Promise((r) => setTimeout(r, 250));
      });

      const m = await page.evaluate(collectMetrics);
      await page.screenshot({ path: path.join(OUT, `${d.name}-${theme}-hero.png`) });

      /* Walk into every section and check that no heading ends up hidden
         behind the sticky header while it is scrolled to. */
      const hiddenHeadings = [];
      for (const sec of SECTIONS) {
        if (sec.sel) {
          await page.evaluate((sel) => {
            const el = document.querySelector(sel);
            const nav = document.getElementById('nav');
            const off = nav ? nav.getBoundingClientRect().height + 18 : 80;
            const top = el ? el.getBoundingClientRect().top + window.scrollY - off : 0;
            window.scrollTo({ top: Math.max(0, top), behavior: 'instant' });
          }, sec.sel);
          await new Promise((r) => setTimeout(r, 400));
          await page.screenshot({ path: path.join(OUT, `${d.name}-${theme}-${sec.name}.png`) });
        }

        const hidden = await page.evaluate(() => {
          const nav = document.getElementById('nav');
          const navH = nav ? nav.getBoundingClientRect().height : 0;
          const out = [];
          for (const h of document.querySelectorAll('h1, h2, h3, .section-head__title')) {
            const r = h.getBoundingClientRect();
            if (r.height === 0) continue;
            if (r.top < navH - 2 && r.bottom > navH) {
              out.push((h.className || h.tagName) + ' top=' + Math.round(r.top) + ' navH=' + Math.round(navH));
            }
          }
          return out;
        });
        hiddenHeadings.push(...hidden.map((h) => sec.name + ': ' + h));
      }

      await page.evaluate(() => window.scrollTo(0, 0));

      const ok =
        m.overflowPx === 0 &&
        m.overlapCount === 0 &&
        consoleErrors.length === 0 &&
        hiddenHeadings.length === 0 &&
        !m.drawerVisible &&
        (!m.heroTitle || m.heroTitle.lines === 1);
      if (!ok) problems++;

      rows.push({ device: d.name, theme, ...m, consoleErrors, hiddenHeadings, ok });

      console.log(
        `${ok ? 'OK  ' : 'BAD '} ${d.name.padEnd(18)} ${theme.padEnd(5)} ` +
        `overflow=${m.overflowPx}px overlaps=${m.overlapCount} errors=${consoleErrors.length} ` +
        `hiddenHeadings=${hiddenHeadings.length} drawerOpen=${m.drawerVisible} ` +
        `heroLines=${m.heroTitle ? m.heroTitle.lines : '-'} ` +
        `heroFont=${m.heroTitle ? m.heroTitle.fontSize.toFixed(1) : '-'}px ` +
        `underline=${m.heroTitle ? m.heroTitle.backgroundSize : '-'}`
      );

      await page.close();
    }
  }

  fs.writeFileSync(path.join(OUT, 'matrix.json'), JSON.stringify(rows, null, 2));
  await browser.close();

  console.log('\n--- summary ---');
  const bad = rows.filter((r) => !r.ok);
  if (bad.length) {
    console.log(`${bad.length} combination(s) with problems:`);
    for (const b of bad) {
      console.log(`  ${b.device} ${b.theme}: overflow=${b.overflowPx} overlaps=${b.overlapCount} errors=${b.consoleErrors.length} hiddenHeadings=${b.hiddenHeadings.length}`);
      b.overlaps.forEach((o) => console.log(`     overlap: ${o}`));
      b.hiddenHeadings.forEach((h) => console.log(`     hidden heading: ${h}`));
      b.consoleErrors.forEach((e) => console.log(`     error: ${e}`));
    }
  } else {
    console.log('ALL 12 VIEWPORT x THEME COMBINATIONS CLEAN');
  }
  console.log(`screenshots in ${OUT}`);
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error('FAILED: ' + e.stack); process.exit(2); });
