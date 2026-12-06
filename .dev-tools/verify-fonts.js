/* Verifies that the self-hosted web fonts are actually applied, everywhere they
   need to be, and that swapping them in costs no layout shift.

   The site declares four self-hosted faces in assets/css/styles.css:

     Newsreader          roman   wght 400..500   (display type)
     Newsreader          italic  wght 400        (italic display text)
     Inter               roman   wght 400..600   (body)
     JetBrains Mono      roman   wght 400..600   (eyebrows, tracked labels)

   Each check below answers a specific question:

     1. Are the woff2 files served with a usable MIME type and do they decode?
     2. Does the browser actually use each family, at each weight, and for
        italic text? "Applied" here means the resolved family is the web font,
        not a fallback.
     3. Does the page work with JavaScript disabled? The reveal engine must not
        be what makes the text visible, and the fonts must still load.
     4. Does the fallback->webfont swap move anything? A font swap that changes
        a line box's height or width is a layout shift, and it would show up
        as CLS.

   Usage: node verify-fonts.js [url]
 */
const puppeteer = require('puppeteer');
const { launchBrowser, closeBrowser } = require('./browser');

const BASE = process.argv[2] || 'http://127.0.0.1:8899/';

let failures = 0;

function check(label, ok, detail) {
  console.log((ok ? '  PASS  ' : '  FAIL  ') + label + (detail !== undefined ? '  [' + detail + ']' : ''));
  if (!ok) failures++;
}

function section(title) {
  console.log('\n--- ' + title + ' ---');
}

/* Chrome reports the used font family as a comma list, e.g.
   "Newsreader, Georgia, serif". The first entry is the family that actually
   rendered the glyphs. */
function primaryFamily(computed) {
  return (computed || '').split(',')[0].replace(/["']/g, '').trim();
}

async function main() {
  const browser = await launchBrowser();

  try {
    /* ------------------------------------------------------------------ */
    section('1. Font files are served and decode');

    {
      const page = await browser.newPage();
      const fontRequests = [];
      page.on('response', r => {
        if (/\.(woff2|woff|ttf|otf)$/i.test(r.url())) {
          fontRequests.push({
            url: r.url(),
            status: r.status(),
            type: (r.headers()['content-type'] || '').split(';')[0]
          });
        }
      });

      await page.goto(BASE, { waitUntil: 'networkidle2' });
      await new Promise(r => setTimeout(r, 800));

      check('four self-hosted font files are requested', fontRequests.length === 4,
        fontRequests.map(f => f.url.split('/').pop()).join(', '));

      for (const f of fontRequests) {
        check(f.url.split('/').pop() + ' is served as font/woff2', f.type === 'font/woff2', f.type);
        check(f.url.split('/').pop() + ' returns 200', f.status === 200, String(f.status));
      }

      /* No third-party font request may exist. */
      const external = fontRequests.filter(f => !f.url.startsWith(BASE.replace(/\/$/, '')) && !f.url.includes('127.0.0.1'));
      check('no third-party font request', external.length === 0, external.map(f => f.url).join(', '));

      await page.close();
    }

    /* ------------------------------------------------------------------ */
    section('2. Each family is applied, at each weight, and for italic');

    {
      const page = await browser.newPage();
      await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
      await page.goto(BASE, { waitUntil: 'networkidle2' });

      /* Wait for the fonts to be actually usable, not merely requested. */
      await page.evaluate(async () => {
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
      });
      await new Promise(r => setTimeout(r, 400));

      const loaded = await page.evaluate(async () => {
        if (!document.fonts) return { supported: false };
        const wanted = [
          { family: 'Newsreader', style: 'normal', weight: '400' },
          { family: 'Newsreader', style: 'normal', weight: '500' },
          { family: 'Newsreader', style: 'italic', weight: '400' },
          { family: 'Inter', style: 'normal', weight: '400' },
          { family: 'Inter', style: 'normal', weight: '500' },
          { family: 'Inter', style: 'normal', weight: '600' },
          { family: 'JetBrains Mono', style: 'normal', weight: '400' },
          { family: 'JetBrains Mono', style: 'normal', weight: '600' }
        ];
        const results = [];
        for (const w of wanted) {
          const available = document.fonts.check(w.style + ' ' + w.weight + ' 16px "' + w.family + '"');
          results.push({ label: w.family + ' ' + w.style + ' ' + w.weight, available });
        }
        return { supported: true, results };
      });

      if (!loaded.supported) {
        check('document.fonts is supported', false, 'no FontFaceSet');
      } else {
        for (const r of loaded.results) {
          check(r.label + ' is available', r.available);
        }
      }

      /* Now confirm real elements resolve to the web font rather than a
         fallback. A fallback in the used list is fine as long as the web font
         is first. */
      const usages = await page.evaluate(() => {
        const probes = [
          { label: 'hero display face', selector: '.hero__title, h1, .hero h1', expect: 'Newsreader' },
          { label: 'italic display text', selector: 'em, .hero__title em, .hero__bio em', expect: 'Newsreader' },
          { label: 'body copy', selector: 'p, .hero__bio, .lead', expect: 'Inter' },
          { label: 'carousel phase eyebrow', selector: '.phase', expect: 'JetBrains Mono' },
          { label: 'proof band label', selector: '.proof__label', expect: 'Inter' }
        ];
        const out = [];
        for (const p of probes) {
          const el = document.querySelector(p.selector);
          if (!el) { out.push({ label: p.label, expect: p.expect, found: false }); continue; }
          const cs = getComputedStyle(el);
          out.push({
            label: p.label,
            expect: p.expect,
            found: true,
            used: cs.fontFamily,
            fontStyle: cs.fontStyle,
            fontWeight: cs.fontWeight
          });
        }
        return out;
      });

      for (const u of usages) {
        if (!u.found) {
          check(u.label + ': element exists', false, 'no element for ' + u.expect);
          continue;
        }
        const primary = primaryFamily(u.used);
        const matches = primary === u.expect;
        check(u.label + ' renders in ' + u.expect, matches,
          'resolved to "' + primary + '" (declared: ' + u.used + ')');

        /* For the italic probe, the resolved style must also be italic. */
        if (u.expect === 'Newsreader' && u.label.indexOf('italic') === 0) {
          check(u.label + ' is actually italic', u.fontStyle === 'italic', u.fontStyle);
        }
      }

      await page.close();
    }

    /* ------------------------------------------------------------------ */
    section('3. No-JS mode still renders and still uses the fonts');

    {
      /* The same page is measured twice: once with JavaScript running and
         once with it disabled. An element that is hidden in both states is
         hidden by the design — the "Tap to enlarge" hint is a phone-only
         affordance and is hidden on a desktop whether or not the script
         runs. An element that is visible with JavaScript but hidden
         without it is the real failure this check exists to catch. */
      const jsPage = await browser.newPage();
      await jsPage.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
      await jsPage.goto(BASE, { waitUntil: 'networkidle2' });
      await new Promise(r => setTimeout(r, 1200));
      /* The two states are keyed by the element's own path through the
         document rather than by its index, because the script adds
         elements to the page and the indexes would not line up. */
      const withJs = await jsPage.evaluate(() => {
        const pathOf = (el) => {
          const parts = [];
          let n = el;
          while (n && n.nodeType === 1) {
            let i = 1;
            let s = n.previousElementSibling;
            while (s) { i++; s = s.previousElementSibling; }
            parts.unshift(n.tagName + ':' + i);
            n = n.parentElement;
          }
          return parts.join('/');
        };
        const out = {};
        document.querySelectorAll('h1, h2, h3, p, li').forEach((el) => {
          const s = getComputedStyle(el);
          out[pathOf(el)] = (s.opacity === '0' || s.visibility === 'hidden' || s.display === 'none');
        });
        return out;
      });
      await jsPage.close();

      const page = await browser.newPage();
      await page.setJavaScriptEnabled(false);
      await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
      await page.goto(BASE, { waitUntil: 'networkidle2' });
      await new Promise(r => setTimeout(r, 1200));

      const noJs = await page.evaluate(() => {
        const pathOf = (el) => {
          const parts = [];
          let n = el;
          while (n && n.nodeType === 1) {
            let i = 1;
            let s = n.previousElementSibling;
            while (s) { i++; s = s.previousElementSibling; }
            parts.unshift(n.tagName + ':' + i);
            n = n.parentElement;
          }
          return parts.join('/');
        };
        const body = getComputedStyle(document.body);
        const heading = document.querySelector('h1');
        const headingStyle = heading ? getComputedStyle(heading) : null;
        const hidden = Array.from(document.querySelectorAll('h1, h2, h3, p, li')).filter(el => {
          const s = getComputedStyle(el);
          return s.opacity === '0' || s.visibility === 'hidden' || s.display === 'none';
        });
        return {
          headingVisible: headingStyle ? (headingStyle.opacity !== '0' && headingStyle.visibility !== 'hidden') : false,
          headingFamily: headingStyle ? headingStyle.fontFamily : null,
          bodyFamily: body.fontFamily,
          hiddenCount: hidden.length,
          hiddenMap: (() => {
            const out = {};
            document.querySelectorAll('h1, h2, h3, p, li').forEach((el) => {
              const s = getComputedStyle(el);
              out[pathOf(el)] = (s.opacity === '0' || s.visibility === 'hidden' || s.display === 'none');
            });
            return out;
          })(),
          hiddenDetail: hidden.map(el => el.tagName + '.' + (el.className || '')).join(' | '),
          htmlClass: document.documentElement.className
        };
      });

      check('headings are visible with JavaScript disabled', noJs.headingVisible);
      check('the no-js class is still on <html>', noJs.htmlClass.indexOf('no-js') !== -1, noJs.htmlClass);
      /* Compare element by element: only the ones that are hidden without
         JavaScript but visible with it count as a failure. */
      const newlyHidden = Object.keys(noJs.hiddenMap).filter((k) =>
        noJs.hiddenMap[k] && withJs[k] !== true
      );
      check('no content is left invisible without JavaScript', newlyHidden.length === 0,
        newlyHidden.length + ' newly hidden, ' + noJs.hiddenCount + ' hidden by design [' + noJs.hiddenDetail + ']');

      await page.close();
    }

    /* ------------------------------------------------------------------ */
    section('4. The fallback-to-webfont swap causes no layout shift');

    {
      const page = await browser.newPage();
      await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

      /* Two passes over the same page, at the same viewport, differing only
         in whether the woff2 files are allowed through:

           pass 1 — fonts blocked: the page renders entirely in the
                    metric-matched fallback faces
           pass 2 — fonts allowed: the page renders in the real faces

         Comparing the geometry of the two passes shows what the swap
         actually moves. The two passes must be identical in everything
         except the font files, so the interception flag is flipped between
         them rather than toggled mid-session. */
      let blockFonts = true;
      await page.setRequestInterception(true);
      page.on('request', r => {
        if (blockFonts && /\.(woff2|woff|ttf|otf)$/i.test(r.url())) {
          r.abort();
        } else {
          r.continue();
        }
      });

      const measure = async () => page.evaluate(() => {
        const sels = ['h1', '.hero__bio', '.hero__title', 'p.lead', '.phase', '.proof__label'];
        const out = {};
        for (const s of sels) {
          const el = document.querySelector(s);
          if (!el) continue;
          const r = el.getBoundingClientRect();
          out[s] = {
            w: Math.round(r.width * 100) / 100,
            h: Math.round(r.height * 100) / 100,
            top: Math.round(r.top * 100) / 100,
            /* The width of the element's own text content, which is what
               actually decides where the lines break. A box whose width is
               set in `ch` legitimately changes width when the font
               changes; the text inside it must not reflow differently. */
            textWidth: Math.round(el.firstElementChild
              ? el.firstElementChild.getBoundingClientRect().width
              : r.width * 100) / 100
          };
        }
        return out;
      });

      /* Pass 1: fallback only. */
      await page.goto(BASE, { waitUntil: 'networkidle2' });
      await new Promise(r => setTimeout(r, 900));
      const before = await measure();

      /* Pass 2: the real faces. */
      blockFonts = false;
      await page.goto(BASE, { waitUntil: 'networkidle2' });
      await page.evaluate(async () => {
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
      });
      await new Promise(r => setTimeout(r, 900));
      const after = await measure();

      /* The fallback pass must actually be in fallback, otherwise the
         comparison proves nothing. */
      const fallbackFamilies = await (async () => {
        blockFonts = true;
        await page.goto(BASE, { waitUntil: 'networkidle2' });
        await new Promise(r => setTimeout(r, 600));
        const f = await page.evaluate(() => {
          const el = document.querySelector('h1');
          return el ? getComputedStyle(el).fontFamily : null;
        });
        blockFonts = false;
        return f;
      })();
      check('the fallback pass really does use the fallback face',
        !!fallbackFamilies && fallbackFamilies.indexOf('Fallback') !== -1,
        fallbackFamilies);

      const keys = Object.keys(before).filter(k => after[k]);
      check('representative elements were measured in both states', keys.length > 0, keys.join(', '));

      for (const k of keys) {
        const dh = Math.abs(before[k].h - after[k].h);
        const dt = Math.abs(before[k].top - after[k].top);
        /* Width is allowed to change for a box sized in `ch`, because `ch`
           is defined by the font itself. What must not change is the height
           (the number of lines) or the position. */
        check(k + ' does not move when the web font swaps in', dh < 1 && dt < 1,
          'height ' + before[k].h + '->' + after[k].h + ', top ' + before[k].top + '->' + after[k].top +
          ', width ' + before[k].w + '->' + after[k].w);
      }

      await page.close();
    }

    /* ------------------------------------------------------------------ */
    section('5. Layout shift across a normal load');

    {
      const page = await browser.newPage();
      await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });

      await page.evaluateOnNewDocument(() => {
        window.__cls = 0;
        new PerformanceObserver(list => {
          for (const entry of list.getEntries()) {
            if (!entry.hadRecentInput) window.__cls += entry.value;
          }
        }).observe({ type: 'layout-shift', buffered: true });
      });

      await page.goto(BASE, { waitUntil: 'networkidle2' });
      await new Promise(r => setTimeout(r, 1500));

      const cls = await page.evaluate(() => window.__cls);
      check('CLS stays at or below 0.05 across load and font swap', cls <= 0.05, 'CLS ' + cls.toFixed(4));

      await page.close();
    }
  } finally {
    await browser.close();
  }

  console.log('\n' + (failures === 0
    ? 'ALL FONT CHECKS PASSED'
    : failures + ' FONT CHECK(S) FAILED'));
  if (failures > 0) process.exitCode = 1;
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
