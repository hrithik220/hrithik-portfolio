/* Phone bug sweep.

   Walks the whole page at phone widths, in both themes, and reports the
   defects the owner asked about: clipped text, overlapping elements,
   horizontal scroll, tiny or misaligned buttons, oversized or undersized
   type, wide letter-spacing that wraps badly, and a back-to-top button
   that covers content.

   Every finding is reported with the section, the width and the theme,
   so each one can be listed in the final report. */
const puppeteer = require('puppeteer');

const URL = process.argv[2] || 'http://127.0.0.1:8899/';
const WIDTHS = [320, 360, 375, 390, 412, 430, 600, 700];
const THEMES = ['dark', 'light'];

const SECTIONS = [
  'about', 'projects', 'research', 'hardware',
  'skills', 'education', 'certificates', 'contact'
];

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  const findings = [];
  try {
    const page = await browser.newPage();

    for (const theme of THEMES) {
      for (const width of WIDTHS) {
        await page.evaluateOnNewDocument((t) => {
          try { localStorage.setItem('hrithik-theme', t); } catch (e) {}
        }, theme);
        await page.setViewport({
          width, height: width <= 430 ? 844 : 900,
          deviceScaleFactor: 1, isMobile: true, hasTouch: true
        });
        await page.goto(URL, { waitUntil: 'networkidle0' });
        await page.evaluate(async () => {
          const step = Math.round(window.innerHeight * 0.6);
          for (let y = 0; y < document.body.scrollHeight; y += step) {
            window.scrollTo(0, y);
            await new Promise((r) => requestAnimationFrame(r));
          }
          window.scrollTo(0, 0);
        });
        await new Promise((r) => setTimeout(r, 600));

        const report = await page.evaluate(async (sections) => {
          const out = { hScroll: null, clipped: [], tinyButtons: [], overlaps: [],
                        tinyText: [], bigText: [], wideTracking: [], toTop: null,
                        sections: [] };

          /* 1. Horizontal scroll */
          const de = document.documentElement;
          if (de.scrollWidth > window.innerWidth + 1) {
            out.hScroll = { scrollWidth: de.scrollWidth, inner: window.innerWidth };
            /* Which element is the widest? */
            let worst = null;
            document.querySelectorAll('body *').forEach((el) => {
              const r = el.getBoundingClientRect();
              if (r.right > window.innerWidth + 1 && r.width > 0) {
                if (!worst || r.right > worst.right) {
                  worst = {
                    right: Math.round(r.right), width: Math.round(r.width),
                    sel: el.tagName.toLowerCase() + (el.className && typeof el.className === 'string'
                      ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : '')
                  };
                }
              }
            });
            out.hScroll.widest = worst;
          }

          /* 2. Clipped text: an element whose content is taller than its box */
          document.querySelectorAll('p, h1, h2, h3, h4, li, span, a, button, figcaption, dd, dt').forEach((el) => {
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden') return;
            if (cs.overflow === 'hidden' || cs.overflowY === 'hidden') {
              if (cs.textOverflow === 'ellipsis' || cs.webkitLineClamp !== 'none') return;
            }
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) return;
            const text = (el.textContent || '').trim();
            if (!text) return;
            if (el.scrollHeight > el.clientHeight + 2 && cs.overflowY !== 'visible') {
              out.clipped.push({
                sel: el.tagName.toLowerCase() + '.' + String(el.className).trim().split(/\s+/)[0],
                text: text.slice(0, 40),
                scrollH: el.scrollHeight, clientH: el.clientHeight
              });
            }
          });

          /* 3. Buttons that are too small to tap */
          document.querySelectorAll('button, a.btn, .btn, [role="button"]').forEach((el) => {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) return;
            const cs = getComputedStyle(el);
            if (cs.display === 'none') return;
            if (r.height < 44 || r.width < 44) {
              out.tinyButtons.push({
                sel: el.tagName.toLowerCase() + '.' + String(el.className).trim().split(/\s+/)[0],
                label: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 24),
                w: Math.round(r.width), h: Math.round(r.height)
              });
            }
          });

          /* 4. Overlapping text: two text elements whose boxes intersect */
          const textEls = Array.from(document.querySelectorAll(
            'p, h1, h2, h3, h4, li, .tag, .chip, .btn, .project__title, .pcard__title, .pcard__text'
          )).filter((el) => {
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            return r.width > 4 && r.height > 4 && cs.visibility !== 'hidden' &&
                   cs.display !== 'none' && (el.textContent || '').trim();
          });
          for (let i = 0; i < textEls.length; i++) {
            const a = textEls[i].getBoundingClientRect();
            for (let j = i + 1; j < textEls.length; j++) {
              const b = textEls[j].getBoundingClientRect();
              /* One inside the other is containment, not an overlap. */
              if (a.left <= b.left + 1 && a.right >= b.right - 1 &&
                  a.top <= b.top + 1 && a.bottom >= b.bottom - 1) continue;
              const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
              const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
              if (ox > 3 && oy > 3) {
                out.overlaps.push({
                  a: textEls[i].tagName.toLowerCase() + '.' + String(textEls[i].className).trim().split(/\s+/)[0],
                  b: textEls[j].tagName.toLowerCase() + '.' + String(textEls[j].className).trim().split(/\s+/)[0],
                  ox: Math.round(ox), oy: Math.round(oy),
                  ta: (textEls[i].textContent || '').trim().slice(0, 22),
                  tb: (textEls[j].textContent || '').trim().slice(0, 22)
                });
              }
            }
          }

          /* 5. Type that is too small to read, or much too large */
          document.querySelectorAll('p, h1, h2, h3, h4, li, .tag, .chip, .btn, .phase, .pcard__kind, .pcard__text').forEach((el) => {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) return;
            const cs = getComputedStyle(el);
            const size = parseFloat(cs.fontSize);
            const text = (el.textContent || '').trim();
            if (!text) return;
            if (size < 11) {
              out.tinyText.push({
                sel: el.tagName.toLowerCase() + '.' + String(el.className).trim().split(/\s+/)[0],
                size: size, text: text.slice(0, 30)
              });
            }
            if (size > 40 && el.tagName === 'P') {
              out.bigText.push({
                sel: el.tagName.toLowerCase() + '.' + String(el.className).trim().split(/\s+/)[0],
                size: size, text: text.slice(0, 30)
              });
            }
          });

          /* 6. Wide letter-spacing that wraps onto many lines */
          document.querySelectorAll('.phase, .pcard__kind, .kind, .tag, .chip-link, .eyebrow').forEach((el) => {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) return;
            const cs = getComputedStyle(el);
            const ls = parseFloat(cs.letterSpacing) || 0;
            const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4;
            const lines = Math.round(r.height / lh);
            if (ls > 1.2 && lines > 2) {
              out.wideTracking.push({
                sel: el.tagName.toLowerCase() + '.' + String(el.className).trim().split(/\s+/)[0],
                ls: ls, lines: lines, text: (el.textContent || '').trim().slice(0, 40)
              });
            }
          });

          /* 7. The back-to-top button over content */
          const toTop = document.querySelector('#toTop');
          if (toTop) {
            window.scrollTo(0, document.body.scrollHeight);
            await new Promise((r) => requestAnimationFrame(r));
            const tr = toTop.getBoundingClientRect();
            const cs = getComputedStyle(toTop);
            if (cs.display !== 'none' && cs.visibility !== 'hidden' && tr.height > 0) {
              /* What is under it? */
              const under = document.elementFromPoint(tr.left + tr.width / 2, tr.top + tr.height / 2);
              const covering = toTop.contains(under) ? null : under;
              out.toTop = {
                visible: true, w: Math.round(tr.width), h: Math.round(tr.height),
                covers: covering ? (covering.tagName.toLowerCase() + '.' +
                  String(covering.className).trim().split(/\s+/)[0]) : null,
                coversText: covering ? (covering.textContent || '').trim().slice(0, 30) : null
              };
            }
          }
          window.scrollTo(0, 0);

          /* 8. Per-section geometry, for the report */
          sections.forEach((id) => {
            const sec = document.getElementById(id);
            if (!sec) return;
            const r = sec.getBoundingClientRect();
            out.sections.push({ id, h: Math.round(r.height) });
          });

          return out;
        }, SECTIONS);

        const push = (kind, list) => {
          (list || []).forEach((f) => findings.push({ kind, width, theme, ...f }));
        };

        if (report.hScroll) {
          findings.push({ kind: 'horizontal-scroll', width, theme, ...report.hScroll });
        }
        push('clipped-text', report.clipped);
        push('tiny-button', report.tinyButtons);
        push('overlap', report.overlaps);
        push('tiny-text', report.tinyText);
        push('big-text', report.bigText);
        push('wide-tracking', report.wideTracking);
        if (report.toTop && report.toTop.covers) {
          findings.push({ kind: 'to-top-covers', width, theme, ...report.toTop });
        }
      }
    }

    /* Report, grouped by kind. */
    const byKind = {};
    findings.forEach((f) => { (byKind[f.kind] = byKind[f.kind] || []).push(f); });

    console.log('=== PHONE BUG SWEEP ===');
    console.log('widths: ' + WIDTHS.join(', ') + '   themes: ' + THEMES.join(', '));
    console.log('');

    const order = ['horizontal-scroll', 'clipped-text', 'tiny-button', 'overlap',
                   'to-top-covers', 'tiny-text', 'big-text', 'wide-tracking'];
    order.forEach((kind) => {
      const list = byKind[kind] || [];
      console.log(`--- ${kind}: ${list.length} ---`);
      /* One line per distinct signature, with the widths it happened at. */
      const groups = {};
      list.forEach((f) => {
        const key = JSON.stringify(Object.fromEntries(
          Object.entries(f).filter(([k]) => !['kind', 'width', 'theme'].includes(k))
        ));
        (groups[key] = groups[key] || { sample: f, at: [] }).at.push(f.width + '/' + f.theme);
      });
      Object.values(groups).forEach((g) => {
        console.log('  ' + JSON.stringify(g.sample, null, 0).slice(0, 260));
        console.log('      at: ' + g.at.join(' '));
      });
      console.log('');
    });

    console.log('TOTAL FINDINGS: ' + findings.length);
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
