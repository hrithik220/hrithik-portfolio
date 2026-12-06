/* Responsive verification harness — dev utility, not part of the deployed site.
 *
 * Loads the portfolio in headless Chrome at each target viewport and reports
 * horizontal overflow, offscreen elements, tap-target sizes and image
 * load failures. Run: node verify-responsive.js [url]
 */
const puppeteer = require('puppeteer');
const { launchBrowser, closeBrowser } = require('./browser');

const URL = process.argv[2] || 'http://127.0.0.1:8899/';
// The 401-440px band is included on purpose: it is where the compact-navigation
// breakpoint used to leave the drawer toggle and the nav on the same row, which
// produced horizontal overflow. It must stay covered as a regression.
const WIDTHS = [1920, 1440, 1366, 1024, 768, 430, 412, 410, 400, 390, 360];
const HEIGHTS = { 1920: 1080, 1440: 900, 1366: 768, 1024: 768, 768: 1024, 430: 932, 412: 915, 410: 915, 400: 800, 390: 844, 360: 800 };

(async () => {
  const browser = await launchBrowser();

  let totalProblems = 0;

  for (const width of WIDTHS) {
    const page = await browser.newPage();
    await page.setViewport({ width, height: HEIGHTS[width], deviceScaleFactor: 1 });

    const consoleErrors = [];
    page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('pageerror', e => consoleErrors.push('PAGEERROR: ' + e.message));

    const failedRequests = [];
    page.on('requestfailed', r => failedRequests.push(r.url() + ' (' + (r.failure() && r.failure().errorText) + ')'));

    await page.goto(URL, { waitUntil: 'networkidle2', timeout: 45000 });
    // let reveal observers and fonts settle
    await page.evaluate(() => document.fonts && document.fonts.ready);
    // Scroll the whole page so lazy images actually load before we measure.
    await page.evaluate(async () => {
      const step = window.innerHeight * 0.8;
      for (let y = 0; y < document.body.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise(r => setTimeout(r, 90));
      }
      window.scrollTo(0, 0);
      document.querySelectorAll('img[loading="lazy"]').forEach(i => { i.loading = 'eager'; });
      await Promise.all(Array.from(document.images).map(i => i.decode().catch(() => {})));
    });
    await new Promise(r => setTimeout(r, 500));

    const report = await page.evaluate(() => {
      const docW = document.documentElement.clientWidth;
      const scrollW = document.documentElement.scrollWidth;

      // Elements extending past the right edge of the viewport.
      // An element is only a real overflow if nothing between it and the
      // root clips it — decorative glows inside an overflow:hidden section
      // are intentionally wider than the viewport.
      const isClipped = el => {
        let p = el.parentElement;
        while (p && p !== document.documentElement) {
          const s = getComputedStyle(p);
          if (s.overflow !== 'visible' || s.overflowX !== 'visible' || s.overflowY !== 'visible') return true;
          p = p.parentElement;
        }
        return false;
      };
      const overflowing = [];
      document.querySelectorAll('body *').forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return;
        const style = getComputedStyle(el);
        if (style.position === 'fixed') return;
        // Skip deliberately off-canvas / hidden elements.
        if (el.classList.contains('skip-link') || el.closest('.skip-link')) return;
        if (el.closest('.honeypot')) return;
        const drawer = el.closest('.drawer');
        if (drawer && drawer.getAttribute('data-open') !== 'true') return;
        if (style.visibility === 'hidden' || style.opacity === '0') return;
        if (isClipped(el)) return;
        if (r.right > docW + 1.5 || r.left < -1.5) {
          overflowing.push({
            tag: el.tagName.toLowerCase(),
            cls: (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || '').toString().slice(0, 60),
            left: Math.round(r.left), right: Math.round(r.right)
          });
        }
      });

      // Images that failed to decode or have no intrinsic size
      const brokenImages = [];
      document.querySelectorAll('img').forEach(img => {
        const s = getComputedStyle(img);
        if (s.display === 'none' || s.visibility === 'hidden') return;
        if (!img.complete || img.naturalWidth === 0) {
          brokenImages.push((img.getAttribute('src') || '?') + ' | alt=' + (img.getAttribute('alt') || '').slice(0, 40));
        }
      });

      // Interactive controls below a comfortable touch size.
      // Inline prose links are exempt: they sit inside running text.
      const smallTargets = [];
      document.querySelectorAll('a, button, input, textarea').forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return;
        const s = getComputedStyle(el);
        if (s.visibility === 'hidden' || s.opacity === '0' || s.display === 'none') return;
        const drawer = el.closest('.drawer');
        if (drawer && drawer.getAttribute('data-open') !== 'true') return;
        /* In the 3D deck the neighbouring cards are scaled down, pushed
           back and faded out. Their contents are not reachable, so their
           rendered size is not a tap-target problem. Only the active
           card is checked. */
        const deckCard = el.closest('.carousel__card');
        if (deckCard && !deckCard.hasAttribute('data-active')) return;
        if (el.classList.contains('link')) return;         // inline text link
        if (el.closest('.prose') || el.closest('.lead')) return;
        if (el.closest('.featured__facts')) return;        // inline definition link
        if (el.closest('.muted')) return;                   // inline footnote link
        if (r.height < 24 || r.width < 24) {
          smallTargets.push({
            tag: el.tagName.toLowerCase(),
            text: (el.textContent || '').trim().slice(0, 28) || el.getAttribute('aria-label') || '',
            w: Math.round(r.width), h: Math.round(r.height)
          });
        }
      });

      // Text that visually overlaps its neighbours
      const overlaps = [];
      const blocks = Array.from(document.querySelectorAll('h1, h2, h3, p, .btn, .tag, .project__title, .eyebrow'));
      const isHidden = el => {
        const s = getComputedStyle(el);
        if (s.visibility === 'hidden' || s.opacity === '0' || s.display === 'none') return true;
        const drawer = el.closest('.drawer');
        if (drawer && drawer.getAttribute('data-open') !== 'true') return true;
        /* A closed drawer is moved off-screen rather than hidden, so its
           contents still report a rectangle. Any ancestor that is off the
           left of the viewport hides its descendants from this check. */
        let p = el.parentElement;
        while (p && p !== document.body) {
          const pr = p.getBoundingClientRect();
          if (pr.right <= 0 || pr.left >= window.innerWidth) return true;
          p = p.parentElement;
        }
        return false;
      };
      /* The 3D deck deliberately overlaps: the neighbouring cards are
         rotated in perspective and are cut off at the edges of the
         stage. `getBoundingClientRect` returns the axis-aligned box of
         the *transformed* element, so two stacked blocks inside a
         rotated card report an overlap that is not on screen, and the
         rotated neighbours report overlaps with the active card.

         The deck is therefore checked in two separate ways:
           * blocks inside the deck are measured in layout space
             (`offsetTop`/`offsetHeight`), which the transform does not
             touch, so a real collision inside a card is still caught;
           * blocks outside the deck are measured with the viewport
             rectangle, which is what the reader actually sees. */
      const inDeck = el => !!el.closest('.carousel__card');
      /* A card that is not the active one is scaled down, pushed back
         and faded out. It is a background element, not readable
         content, so it is left out of the overlap check entirely. */
      const isActiveCard = el => {
        const card = el.closest('.carousel__card');
        return !card || card.hasAttribute('data-active');
      };
      /* The offset of an element inside the card, measured in the card's
         own coordinate space.

         `offsetLeft`/`offsetTop` are relative to the element's
         `offsetParent`, which is not always the card: in the flowing
         (scroll-snap) layout the card is positioned relatively and the
         offset parent is the stage. The offsets are therefore accumulated
         up to the card, whichever way the tree is arranged. */
      const offsetIn = (el, stop) => {
        let x = 0, y = 0, n = el;
        while (n && n !== stop) {
          x += n.offsetLeft;
          y += n.offsetTop;
          n = n.offsetParent;
        }
        return { x: x - (stop ? stop.offsetLeft : 0), y: y - (stop ? stop.offsetTop : 0) };
      };
      const layoutBox = el => {
        const card = el.closest('.carousel__card');
        const cb = card.getBoundingClientRect();
        const off = offsetIn(el, card);
        const left = cb.left + off.x;
        const top = cb.top + off.y;
        return {
          left: left, top: top,
          width: el.offsetWidth, height: el.offsetHeight,
          right: left + el.offsetWidth, bottom: top + el.offsetHeight
        };
      };
      const boxOf = el => inDeck(el) ? layoutBox(el) : el.getBoundingClientRect();

      for (let i = 0; i < blocks.length; i++) {
        for (let j = i + 1; j < blocks.length; j++) {
          const a = blocks[i], b = blocks[j];
          if (a.contains(b) || b.contains(a)) continue;
          if (isHidden(a) || isHidden(b)) continue;
          /* A block in the deck and a block outside it are in different
             layout contexts and are never compared. */
          if (inDeck(a) !== inDeck(b)) continue;
          if (!isActiveCard(a) || !isActiveCard(b)) continue;
          const ra = boxOf(a), rb = boxOf(b);
          if (ra.width === 0 || rb.width === 0) continue;
          const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
          const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
          if (ox > 6 && oy > 6) {
            overlaps.push({
              a: a.tagName.toLowerCase() + ':' + (a.textContent || '').trim().slice(0, 22),
              b: b.tagName.toLowerCase() + ':' + (b.textContent || '').trim().slice(0, 22),
              ox: Math.round(ox), oy: Math.round(oy)
            });
          }
        }
      }

      return {
        docW, scrollW,
        horizontalOverflow: scrollW - docW,
        overflowing: overflowing.slice(0, 12),
        brokenImages,
        smallTargets: smallTargets.slice(0, 12),
        overlaps: overlaps.slice(0, 8),
        navVisible: !!document.querySelector('.nav__links') && getComputedStyle(document.querySelector('.nav__links')).display !== 'none',
        drawerToggleVisible: !!document.querySelector('.nav__toggle') && getComputedStyle(document.querySelector('.nav__toggle')).display !== 'none',
        heroCols: getComputedStyle(document.querySelector('.hero__grid')).gridTemplateColumns,
        heroColCount: getComputedStyle(document.querySelector('.hero__grid')).gridTemplateColumns.split(' ').filter(Boolean).length,
        heroCopyWidth: Math.round(document.querySelector('.hero__copy').getBoundingClientRect().width),
        theme: document.documentElement.getAttribute('data-theme'),
        h1Size: getComputedStyle(document.querySelector('.hero__title')).fontSize,
        bodyScrollH: document.body.scrollHeight
      };
    });

    /* The hero is two columns on every width: the copy on the left and
       the portrait on the right, at a size the screen can carry.

       It used to collapse to one column below the tablet breakpoint, and
       the portrait went below the copy — which put the photograph some
       eight hundred pixels down the page, so on a phone the first
       screen held no picture of the person at all. A later stylesheet
       redefining .hero__grid can silently beat a media query in an
       earlier one, which is how the phone layout ended up as two narrow
       columns with the headline squeezed and clipped. The column count
       is asserted directly so that regression cannot come back
       unnoticed. */
    const heroColsExpected = 2;
    const heroColsWrong = report.heroColCount !== heroColsExpected;

    const problems =
      (report.horizontalOverflow > 1 ? 1 : 0) +
      report.overflowing.length + report.brokenImages.length +
      report.smallTargets.length + report.overlaps.length + consoleErrors.length +
      (heroColsWrong ? 1 : 0);

    totalProblems += problems;

    console.log('\n=== ' + width + 'x' + HEIGHTS[width] + ' ===');
    console.log('  scrollW-docW overflow : ' + report.horizontalOverflow + 'px ' + (report.horizontalOverflow > 1 ? '<<< FAIL' : 'OK'));
    console.log('  desktop nav visible   : ' + report.navVisible + ' | drawer toggle: ' + report.drawerToggleVisible);
    console.log('  hero grid columns     : ' + report.heroCols + ' (' + report.heroColCount + ' col, expected ' + heroColsExpected + ')');
    console.log('  h1 font-size          : ' + report.h1Size + ' | theme: ' + report.theme);
    console.log('  page height           : ' + report.bodyScrollH + 'px');
    if (heroColsWrong) console.log('  HERO COLUMNS WRONG     : expected ' + heroColsExpected + ', got ' + report.heroColCount);
    if (report.overflowing.length) console.log('  OVERFLOWING: ' + JSON.stringify(report.overflowing));
    if (report.brokenImages.length) console.log('  BROKEN IMAGES: ' + JSON.stringify(report.brokenImages));
    if (report.smallTargets.length) console.log('  SMALL TARGETS: ' + JSON.stringify(report.smallTargets));
    if (report.overlaps.length) console.log('  OVERLAPS: ' + JSON.stringify(report.overlaps));
    if (consoleErrors.length) console.log('  CONSOLE ERRORS: ' + JSON.stringify(consoleErrors.slice(0, 5)));
    if (failedRequests.length) console.log('  FAILED REQUESTS: ' + JSON.stringify(failedRequests.slice(0, 5)));
    if (problems === 0) console.log('  -> CLEAN');

    await page.close();
  }

  console.log('\n================================');
  console.log(totalProblems === 0 ? 'ALL VIEWPORTS CLEAN' : 'TOTAL PROBLEM GROUPS: ' + totalProblems);
  await browser.close();
  process.exit(totalProblems === 0 ? 0 : 1);
})().catch(e => { console.error('HARNESS FAILED: ' + e.message); process.exit(2); });
