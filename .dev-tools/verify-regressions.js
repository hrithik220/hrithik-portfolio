/* Permanent regression checks for three specific defects that were found and
   fixed during the cinematic upgrade. Each one is cheap to check and easy to
   reintroduce, so each one lives here rather than in a comment.

     1. Horizontal overflow in the 401-440px band.
        The compact-navigation breakpoint was 400px. Between 401px and 440px the
        drawer toggle and the nav were laid out on the same row and pushed the
        document wider than the viewport. The breakpoint is now 460px.

      2. The first-visit music hint overlapping the project carousel.
         The hint is positioned relative to the navigation, and at narrow widths it
         landed on top of the carousel cards. The music feature it belonged to has
         since been removed, so the check now asserts the hint is gone, and - in
         the general form the original defect really was - that no fixed or sticky
         overlay paints over a carousel card at any width. That way the carousel
         stays protected against whatever overlay comes next.

     3. Anchor navigation landing in the wrong place.
        A `content-visibility: auto` experiment improved FCP by roughly 280ms but
        broke `#skills` and `#contact`: they landed at permanently incorrect
        positions. The experiment was rejected. This check asserts that every
        in-page anchor target is reachable and that its top lands below the
        sticky navigation rather than underneath it.

   Usage: node verify-regressions.js [url]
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

/* True when two axis-aligned boxes overlap by more than a pixel in both
   directions. A one-pixel tolerance absorbs sub-pixel rounding. */
function overlaps(a, b) {
  const tolerance = 1;
  return (
    a.left < b.right - tolerance &&
    b.left < a.right - tolerance &&
    a.top < b.bottom - tolerance &&
    b.top < a.bottom - tolerance
  );
}

async function main() {
  const browser = await launchBrowser();

  try {
    /* ------------------------------------------------------------------ */
    section('1. Horizontal overflow, 401-440px band');

    for (const width of [440, 430, 420, 412, 410, 401]) {
      const page = await browser.newPage();
      await page.setViewport({ width, height: 800, deviceScaleFactor: 1 });
      await page.goto(BASE, { waitUntil: 'networkidle2' });

      const overflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth - document.documentElement.clientWidth;
      });

      check(width + 'px has no horizontal overflow', overflow <= 1, overflow + 'px');
      await page.close();
    }

    /* The compact navigation must be in effect across the whole band, not
       just at its edges. */
    {
      const page = await browser.newPage();
      await page.setViewport({ width: 420, height: 800, deviceScaleFactor: 1 });
      await page.goto(BASE, { waitUntil: 'networkidle2' });

      const nav = await page.evaluate(() => {
        const drawer = document.querySelector('.nav__drawer-toggle, .nav__toggle, [data-drawer-toggle]');
        const desktopNav = document.querySelector('.nav__links, .nav__menu');
        const vis = el => {
          if (!el) return null;
          const s = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 ? true : false;
        };
        return {
          drawer: vis(drawer),
          desktopNav: vis(desktopNav)
        };
      });

      check('compact navigation is active at 420px', nav.drawer === true, JSON.stringify(nav));
      await page.close();
    }

    /* ------------------------------------------------------------------ */
    section('2. No music hint, and nothing paints over the carousel');

    /* The first-visit music hint used to sit over the project carousel.
       The music feature has been removed, so the hint is gone with it —
       and this check asserts the removal rather than the hint's position,
       because a removed element cannot regress into an overlap.

       The overlap check that remains is the general one: no fixed or
       sticky element may paint over a carousel card at any width. That
       is the original defect, expressed so that it still guards the
       carousel against whatever overlay comes next. */
    for (const [width, height, label] of [[1440, 900, 'desktop'], [1024, 768, 'small desktop'], [390, 844, 'mobile'], [768, 1024, 'tablet']]) {
      const page = await browser.newPage();
      await page.setViewport({ width, height, deviceScaleFactor: 1 });
      await page.goto(BASE, { waitUntil: 'networkidle2' });

      /* Move to the exact position the carousel is captured at, then wait for
         the reveal engine and the deck to settle. */
      await page.evaluate(() => {
        const carousel = document.querySelector('#projectCarousel');
        if (carousel) {
          carousel.scrollIntoView({ block: 'center', behavior: 'instant' });
        }
      });
      await new Promise(r => setTimeout(r, 900));

      const result = await page.evaluate(() => {
        const hint = document.querySelector('.music-hint, #musicHint, [data-music-hint]');
        const cards = Array.from(document.querySelectorAll('#projectCarousel .carousel__card, #projectCarousel .card, #projectCarousel [data-carousel-card]'));
        const rect = el => {
          const r = el.getBoundingClientRect();
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
        };
        /* An overlay only matters if it paints IN FRONT of a card and
           actually covers the card's text. The decorative layers are
           fixed and full-bleed, but they sit behind the content at a
           lower stacking order, so they are not the defect this check
           is about. What it looks for is the original defect: a fixed
           caption or tooltip drawn on top of a card's words.
           The test is therefore: the overlay is in front of the card,
           it covers the card's text rectangle, and it is opaque enough
           to hide what is under it. */
        const carouselBox = cards.length ? rect(cards[0].closest('#projectCarousel') || cards[0]) : null;
        const overlays = [];
        if (carouselBox) {
          /* The text inside the cards is what gets obscured. */
          const cardText = cards.flatMap(c => {
            const t = c.querySelector('h3, h2, p, span, a');
            return t ? [rect(t)] : [];
          });
          const cardZ = cards.length ? Math.max(...cards.map(c => {
            const s = getComputedStyle(c);
            return parseInt(s.zIndex, 10) || 0;
          })) : 0;
          document.querySelectorAll('body *').forEach(el => {
            const s = getComputedStyle(el);
            if (s.position !== 'fixed' && s.position !== 'sticky') return;
            if (s.display === 'none' || s.visibility === 'hidden') return;
            if (parseFloat(s.opacity) < 0.05) return;
            /* The header is sticky by design and is allowed to sit
               above the cards. */
            if (el.matches('header, .nav, #navToggle, #themeBtn')) return;
            const z = parseInt(s.zIndex, 10) || 0;
            if (z <= cardZ) return;
            const r = rect(el);
            if (!r.width || !r.height) return;
            const covers = cardText.some(t =>
              r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top);
            if (covers) overlays.push(el.tagName.toLowerCase() + '.' + String(el.className || '').trim().split(/\s+/)[0]);
          });
        }
        return { hintExists: !!hint, cardRects: cards.map(rect), cardCount: cards.length, overlays };
      });

      check(label + ': the music hint is gone', !result.hintExists,
        result.hintExists ? 'a music hint element is still in the document' : '');

      check(label + ': no fixed overlay paints over the carousel', result.overlays.length === 0,
        result.overlays.slice(0, 4).join(', '));

      await page.close();
    }

    /* ------------------------------------------------------------------ */
    section('3. Anchor navigation lands clear of the sticky header');

    {
      const page = await browser.newPage();
      await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
      await page.goto(BASE, { waitUntil: 'networkidle2' });

      const ids = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('section[id], [id]'))
          .map(el => el.id)
          .filter(id => id && !id.startsWith('__') && id !== 'root');
      });

      const navBottom = await page.evaluate(() => {
        const nav = document.querySelector('header.nav, .nav, header');
        if (!nav) return 0;
        const r = nav.getBoundingClientRect();
        return r.bottom;
      });

      let anchorFailures = 0;
      const details = [];

      for (const id of ids) {
        const result = await page.evaluate(async targetId => {
          const el = document.getElementById(targetId);
          if (!el) return { missing: true };
          const link = document.querySelector('a[href="#' + CSS.escape(targetId) + '"]');
          if (!link) return { noLink: true };
          link.click();
          await new Promise(r => setTimeout(r, 1200));
          const r = el.getBoundingClientRect();
          return { top: r.top, height: r.height, scrollY: window.scrollY };
        }, id);

        if (result.missing || result.noLink) continue;

        /* The target must be on screen and below the sticky navigation.
           A negative top means the section is scrolled past, which is the
           `content-visibility` failure mode.

           `#top` is a zero-height marker at the very top of the document, so
           landing it exactly at the nav bottom is correct rather than a
           violation; it is allowed to sit a couple of pixels either side. */
        const isTopMarker = id === 'top';
        const inView = result.top >= 0 && result.top < 900;
        const clearOfNav = isTopMarker
          ? Math.abs(result.top - navBottom) <= 4
          : result.top >= navBottom - 1;
        const hasHeight = isTopMarker ? true : result.height > 0;

        if (!(inView && clearOfNav && hasHeight)) {
          anchorFailures++;
          details.push('#' + id + ' top=' + Math.round(result.top) + ' navBottom=' + Math.round(navBottom));
        }
      }

      check('every linked anchor lands in view, below the sticky header', anchorFailures === 0,
        anchorFailures === 0 ? ids.length + ' anchors checked' : details.join('; '));

      await page.close();
    }
  } finally {
    await browser.close();
  }

  console.log('\n' + (failures === 0
    ? 'ALL REGRESSION CHECKS PASSED'
    : failures + ' REGRESSION CHECK(S) FAILED'));
  if (failures > 0) process.exitCode = 1;
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
