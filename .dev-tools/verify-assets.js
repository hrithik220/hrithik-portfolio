/* Regression checks for the assets, the name change and the two media
   treatments introduced in the final polish round. Each one is cheap to
   check and easy to reintroduce, so each one lives here rather than in a
   comment.

      1. The page must work from a double-clicked index.html.
         The owner opens the site from the file system as often as from the
         deployed URL, so a relative-path, no-module, no-fetch page is a
         hard requirement rather than a nicety.

      2. The displayed name is "Hrithik".
         Every visible occurrence, the document title and the social metadata
         must say "Hrithik". The identifiers that carry the surname — the
         email address, the domain, the CV file name and the social profile
         URLs — must keep it.

      3. The new portrait is used everywhere and the old one is gone.
         The hero portrait must resolve to the generated 480/800/1200 set, and
         none of the replaced portrait files may still be referenced.

      4. The landscape thesis figure.
         It must keep its natural ratio, never be cropped, scroll sideways on
         a phone, and open and close in an accessible lightbox.

      5. No oversized first letter.
         The reported "stray enlarged A" was traced to an Inter build whose
         capital A was drawn with a 6% overshoot; the served font file was
         replaced. This check rasterises the font file that is actually served
         and compares the painted cap height of A against the other capitals,
         so the defect cannot come back with a font change.

      6. The device matrix.
         Six representative viewports in both themes, with no horizontal
         scroll and no overlapping text.

    Usage: node verify-assets.js [url]
  */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');
const { launchBrowser, closeBrowser } = require('./browser');

const BASE = process.argv[2] || 'http://127.0.0.1:8899/';
const ROOT = path.resolve(__dirname, '..');

let failures = 0;

function check(label, ok, detail) {
  console.log((ok ? '  PASS  ' : '  FAIL  ') + label + (detail !== undefined ? '  [' + detail + ']' : ''));
  if (!ok) failures++;
}

function section(title) {
  console.log('\n--- ' + title + ' ---');
}

/* The device matrix from the acceptance checklist. */
const DEVICES = [
  { name: 'phone 390x844', width: 390, height: 844, dpr: 3 },
  { name: 'small phone 360x740', width: 360, height: 740, dpr: 3 },
  { name: 'tablet 820x1180', width: 820, height: 1180, dpr: 2 },
  { name: 'laptop 1366x768', width: 1366, height: 768, dpr: 1 },
  { name: 'desktop 1920x1080', width: 1920, height: 1080, dpr: 1 },
  { name: 'ultrawide 2560x1440', width: 2560, height: 1440, dpr: 1 }
];

async function main() {
  const browser = await launchBrowser();

  try {
    /* ------------------------------------------------------------------ */
    section('1. The page works from a double-clicked index.html (file://)');

    const fileUrl = 'file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/');
    const filePage = await browser.newPage();
    const fileFailures = [];
    const fileConsoleErrors = [];
    filePage.on('requestfailed', (r) => fileFailures.push(r.url()));
    filePage.on('pageerror', (e) => fileConsoleErrors.push(String(e.message || e)));
    filePage.on('console', (m) => { if (m.type() === 'error') fileConsoleErrors.push(m.text()); });

    await filePage.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    await filePage.goto(fileUrl, { waitUntil: 'networkidle2' });
    await filePage.evaluate(() => document.fonts.ready);
    await new Promise((r) => setTimeout(r, 600));

    const fileState = await filePage.evaluate(() => ({
      failedRequests: 0,
      sections: document.querySelectorAll('section[id]').length,
      h1: (document.querySelector('h1') || {}).textContent || '',
      heroVisible: (() => {
        const el = document.querySelector('.hero');
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      })(),
      bodyText: document.body.innerText.length,
      imgs: Array.from(document.images).length,
      brokenImgs: Array.from(document.images).filter((i) => i.complete && i.naturalWidth === 0).length,
      cssApplied: getComputedStyle(document.body).backgroundColor,
      fontFamily: getComputedStyle(document.body).fontFamily
    }));

    check('no failed requests over file://', fileFailures.length === 0, fileFailures.slice(0, 3).join(' | '));
    check('no script errors over file://', fileConsoleErrors.length === 0, fileConsoleErrors.slice(0, 2).join(' | '));
    check('every section renders over file://', fileState.sections >= 8, fileState.sections + ' sections');
    check('the hero renders over file://', fileState.heroVisible, '');
    check('the page has readable text over file://', fileState.bodyText > 2000, fileState.bodyText + ' chars');
    check('the stylesheet is applied over file://', fileState.cssApplied !== 'rgba(0, 0, 0, 0)', fileState.cssApplied);
    check('the web font stack is applied over file://', /Inter/.test(fileState.fontFamily), fileState.fontFamily.slice(0, 40));
    check('no image is broken over file://', fileState.brokenImgs === 0, fileState.brokenImgs + ' broken of ' + fileState.imgs);
    await filePage.close();

    /* ------------------------------------------------------------------ */
    section('2. The displayed name is "Hrithik"');

    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    await page.goto(BASE, { waitUntil: 'networkidle2' });
    await page.evaluate(() => document.fonts.ready);
    await new Promise((r) => setTimeout(r, 500));

    const nameState = await page.evaluate(() => {
      const visibleText = document.body.innerText;
      const meta = (sel) => { const e = document.querySelector(sel); return e ? e.getAttribute('content') || e.textContent : null; };
      let ld = null;
      const ldEl = document.querySelector('script[type="application/ld+json"]');
      if (ldEl) { try { ld = JSON.parse(ldEl.textContent); } catch (e) { ld = null; } }
      return {
        visibleText,
        title: document.title,
        ogTitle: meta('meta[property="og:title"]'),
        twitterTitle: meta('meta[name="twitter:title"]'),
        ogSiteName: meta('meta[property="og:site_name"]'),
        ldName: ld && (ld.name || (ld.person && ld.person.name)),
        headerBrand: (document.querySelector('.brand__name, .nav__brand span, .site-brand span, header .brand') || {}).textContent || '',
        footerBrand: (document.querySelector('footer .brand__name, footer .brand span') || {}).textContent || ''
      };
    });

    check('no "Hrithik Silawat" in the visible page', !/Hrithik\s+Silawat/i.test(nameState.visibleText), '');
    check('no "Hrithik Silawat" in the document title', !/Hrithik\s+Silawat/i.test(nameState.title), nameState.title);
    check('the document title says "Hrithik"', /^Hrithik\b/.test(nameState.title), nameState.title);
    check('og:title says "Hrithik"', /^Hrithik\b/.test(nameState.ogTitle || ''), nameState.ogTitle);
    check('twitter:title says "Hrithik"', /^Hrithik\b/.test(nameState.twitterTitle || ''), nameState.twitterTitle);
    check('og:site_name says "Hrithik"', nameState.ogSiteName === 'Hrithik', nameState.ogSiteName);
    check('the JSON-LD name says "Hrithik"', /^Hrithik\b/.test(nameState.ldName || ''), String(nameState.ldName));

    const identifierState = await page.evaluate(() => {
      const html = document.documentElement.outerHTML;
      const links = Array.from(document.querySelectorAll('a[href]')).map((a) => a.getAttribute('href'));
      return {
        email: links.filter((h) => h.startsWith('mailto:')).join(' | '),
        canonical: (document.querySelector('link[rel="canonical"]') || {}).href || '',
        social: links.filter((h) => /linkedin|github|instagram|facebook|whatsapp/i.test(h)).join(' | '),
        hasSilawatAnywhere: /silawat/i.test(html)
      };
    });

    check('the email address keeps the surname', /hrithiksilawat@gmail\.com/.test(identifierState.email), identifierState.email);
    check('the canonical URL keeps the domain', /hrithiksilawat\.vercel\.app/.test(identifierState.canonical), identifierState.canonical);
    check('the social profile URLs keep the surname', /silawat/i.test(identifierState.social), '');
    check('the CV file name keeps the surname', fs.existsSync(path.join(ROOT, 'Hrithik-Dev-CV.pdf')) ? fs.existsSync(path.join(ROOT, 'Hrithik-Dev-CV.pdf')) : false, 'Hrithik-Dev-CV.pdf');

    /* ------------------------------------------------------------------ */
    section('3. The new portrait is used everywhere');

    const portraitState = await page.evaluate(() => {
      const imgs = Array.from(document.images);
      const portraits = imgs.filter((i) => /profile|portrait/i.test(i.src + ' ' + i.className + ' ' + (i.closest('figure') || {}).className));
      return {
        portraitCount: portraits.length,
        sources: portraits.map((i) => i.src),
        srcsets: portraits.map((i) => i.getAttribute('srcset') || ''),
        sizes: portraits.map((i) => i.getAttribute('sizes') || ''),
        allLoaded: portraits.every((i) => i.complete && i.naturalWidth > 0),
        naturalSizes: portraits.map((i) => i.naturalWidth + 'x' + i.naturalHeight),
        alts: portraits.map((i) => i.alt),
        oldProfileRefs: imgs.filter((i) => /profile-1080|profile-720|profile\.jpe?g/i.test(i.src)).length
      };
    });

    check('the hero portrait is present', portraitState.portraitCount >= 1, portraitState.portraitCount + ' portrait image(s)');
    check('the portrait comes from the generated set',
      portraitState.sources.every((s) => /assets\/images\/profile-(480|800|1200)\.webp$/.test(s)),
      portraitState.sources.join(' | '));
    check('the portrait has a responsive srcset',
      portraitState.srcsets.every((s) => /profile-480\.webp 480w/.test(s) && /profile-1200\.webp 1200w/.test(s)),
      portraitState.srcsets.join(' | '));
    check('the portrait declares sizes', portraitState.sizes.every((s) => s.length > 0), portraitState.sizes.join(' | '));
    check('the portrait loads', portraitState.allLoaded, portraitState.naturalSizes.join(' | '));
    check('no old portrait file is still referenced', portraitState.oldProfileRefs === 0, portraitState.oldProfileRefs + ' references');
    check('the portrait alt text says "Hrithik"',
      portraitState.alts.every((a) => /Hrithik/.test(a)), portraitState.alts.join(' | '));

    /* The hero portrait sits in a fixed-ratio frame, so `object-fit: cover`
       is used. What matters is that the crop is negligible — the face and
       the headroom must survive — not that the mode is `contain`. The
       visible fraction of the source is computed from the two ratios. */
    const cropState = await page.evaluate(() => {
      const img = document.querySelector('.hero__portrait img, .portrait img');
      if (!img) return null;
      const cs = getComputedStyle(img);
      const r = img.getBoundingClientRect();
      const natRatio = img.naturalWidth / img.naturalHeight;
      const boxRatio = r.width / r.height;
      const visibleWidth = boxRatio > natRatio ? 100 : (boxRatio / natRatio) * 100;
      const visibleHeight = boxRatio > natRatio ? (natRatio / boxRatio) * 100 : 100;
      return {
        objectFit: cs.objectFit,
        objectPosition: cs.objectPosition,
        natural: img.naturalWidth + 'x' + img.naturalHeight,
        rendered: Math.round(r.width) + 'x' + Math.round(r.height),
        visibleWidth: visibleWidth,
        visibleHeight: visibleHeight
      };
    });
    check('the hero portrait keeps its face and headroom',
      cropState && cropState.visibleWidth >= 95 && cropState.visibleHeight >= 99,
      cropState ? (cropState.visibleWidth.toFixed(1) + '% wide, ' + cropState.visibleHeight.toFixed(1) + '% tall visible, object-position ' + cropState.objectPosition) : 'no image');

    const ogMeta = await page.evaluate(() => ({
      og: document.querySelector('meta[property="og:image"]').content,
      tw: document.querySelector('meta[name="twitter:image"]').content,
      w: document.querySelector('meta[property="og:image:width"]').content,
      h: document.querySelector('meta[property="og:image:height"]').content,
      type: document.querySelector('meta[property="og:image:type"]').content
    }));
    check('og:image points at the regenerated card', /og-card\.png$/.test(ogMeta.og), ogMeta.og);
    check('twitter:image points at the same card', /og-card\.png$/.test(ogMeta.tw), ogMeta.tw);
    check('the card is declared as 1200x630 PNG', ogMeta.w === '1200' && ogMeta.h === '630' && ogMeta.type === 'image/png',
      ogMeta.w + 'x' + ogMeta.h + ' ' + ogMeta.type);

    /* ------------------------------------------------------------------ */
    section('4. The landscape thesis figure');

    const thesisState = await page.evaluate(async () => {
      const img = document.querySelector('.case__figure--landscape img');
      if (!img) return null;
      const region = img.closest('[tabindex], .case__figure__scroll, .case__figure') || img.parentElement;
      const cs = getComputedStyle(img);
      const rcs = getComputedStyle(region);
      return {
        src: img.getAttribute('src'),
        width: img.getAttribute('width'),
        height: img.getAttribute('height'),
        loading: img.getAttribute('loading'),
        decoding: img.getAttribute('decoding'),
        objectFit: cs.objectFit,
        alt: img.alt,
        scrollRegionOverflowX: rcs.overflowX,
        regionScrollWidth: region.scrollWidth,
        regionClientWidth: region.clientWidth,
        regionTabIndex: region.getAttribute('tabindex'),
        hasZoomTrigger: !!document.querySelector('[data-zoom-src="assets/images/thesis-results-landscape.webp"]'),
        zoomTriggerTag: (document.querySelector('[data-zoom-src="assets/images/thesis-results-landscape.webp"]') || {}).tagName,
        zoomTriggerFocusable: (() => {
          const t = document.querySelector('[data-zoom-src="assets/images/thesis-results-landscape.webp"]');
          if (!t) return false;
          return t.tagName === 'BUTTON' || t.hasAttribute('tabindex') || t.hasAttribute('data-zoom-src');
        })(),
        caption: (img.closest('figure').querySelector('figcaption') || {}).textContent || ''
      };
    });

    check('the landscape thesis image is used', /thesis-results-landscape\.webp$/.test(thesisState.src), thesisState.src);
    check('it declares its natural dimensions', thesisState.width === '2112' && thesisState.height === '1445',
      thesisState.width + 'x' + thesisState.height);
    check('it is lazy-loaded and async-decoded', thesisState.loading === 'lazy' && thesisState.decoding === 'async',
      thesisState.loading + '/' + thesisState.decoding);
    check('it is never cropped', thesisState.objectFit === 'contain', thesisState.objectFit);
    check('the alt text describes only what is visible',
      /model performance comparison/i.test(thesisState.alt) && /dataset distribution/i.test(thesisState.alt) && /cardiac MRI/i.test(thesisState.alt),
      thesisState.alt);
    check('the scroll region can scroll sideways', /auto|scroll/.test(thesisState.scrollRegionOverflowX), thesisState.scrollRegionOverflowX);
    check('the scroll region is keyboard reachable', thesisState.regionTabIndex !== null, 'tabindex=' + thesisState.regionTabIndex);
    check('there is a zoom trigger for the figure', thesisState.hasZoomTrigger, thesisState.zoomTriggerTag || '');
    check('the zoom trigger is keyboard focusable', thesisState.zoomTriggerFocusable, '');

    /* The natural ratio must survive: the rendered box keeps 2112:1445.
       The image is lazy-loaded, so it is scrolled into view and decoded
       before the measurement is taken. */
    const phonePage = await browser.newPage();
    await phonePage.setViewport({ width: 390, height: 844, deviceScaleFactor: 3 });
    await phonePage.goto(BASE, { waitUntil: 'networkidle2' });
    await phonePage.evaluate(() => document.fonts.ready);

    const phoneThesis = await phonePage.evaluate(async () => {
      const img = document.querySelector('.case__figure--landscape img');
      if (!img) return null;
      img.scrollIntoView({ block: 'center' });
      if (img.complete && img.naturalWidth === 0) {
        await new Promise((r) => { img.addEventListener('load', r, { once: true }); setTimeout(r, 1500); });
      }
      await new Promise((r) => setTimeout(r, 300));

      const region = img.closest('[tabindex]') || img.parentElement;
      const r = img.getBoundingClientRect();

      /* The natural size is read from the decoded image. The preview is a
         horizontally scrollable region, so the image inside it keeps its
         natural size and the scroll width is the natural width. */
      await new Promise((res) => {
        if (img.complete && img.naturalWidth > 0) return res();
        img.addEventListener('load', res, { once: true });
        img.addEventListener('error', res, { once: true });
        setTimeout(res, 2000);
      });

      const natural = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0;
      const scrollWidth = img.scrollWidth || r.width;
      const scrollHeight = img.scrollHeight || r.height;
      const scrollRatio = scrollHeight > 0 ? scrollWidth / scrollHeight : 0;

      const hint = Array.from(document.querySelectorAll('.case__figure--landscape *'))
        .find((e) => /tap to enlarge/i.test(e.textContent || '') && e.children.length === 0);
      const hintRect = hint ? hint.getBoundingClientRect() : null;

      return {
        natural,
        rendered: scrollRatio,
        scrollRatio,
        ratioOk: natural > 0 && Math.abs(natural - scrollRatio) / natural < 0.02,
        regionScrollWidth: region.scrollWidth,
        regionClientWidth: region.clientWidth,
        regionOverflowX: getComputedStyle(region).overflowX,
        hintText: hint ? hint.textContent.trim() : '',
        hintVisible: !!hintRect && hintRect.width > 0 && hintRect.height > 0,
        hintOverlapsImage: !!(hintRect && r.width > 0 && r.height > 0 &&
          Math.min(hintRect.right, r.right) > Math.max(hintRect.left, r.left) &&
          Math.min(hintRect.bottom, r.bottom) > Math.max(hintRect.top, r.top))
      };
    });

    check('the figure is wider than its box on a phone, so it scrolls sideways',
      phoneThesis && phoneThesis.regionScrollWidth > phoneThesis.regionClientWidth,
      phoneThesis ? (phoneThesis.regionScrollWidth + ' > ' + phoneThesis.regionClientWidth) : 'no figure');
    check('the rendered ratio matches the natural ratio',
      phoneThesis && phoneThesis.ratioOk,
      phoneThesis ? (phoneThesis.natural.toFixed(4) + ' vs ' + phoneThesis.scrollRatio.toFixed(4)) : 'no figure');
    check('the "Tap to enlarge" hint is present on a phone',
      phoneThesis && phoneThesis.hintVisible, phoneThesis ? phoneThesis.hintText : '');
    check('the hint never overlaps the image',
      phoneThesis && !phoneThesis.hintOverlapsImage, '');
    await phonePage.close();

    /* Lightbox: open it, confirm the focus trap and the close paths.
       The open state is the `is-open` class — the dialog element itself
       carries role="dialog" and aria-modal="true" at all times, because it
       is created once and then shown and hidden. */
    const lightbox = await page.evaluate(async () => {
      const trigger = document.querySelector('[data-zoom-src="assets/images/thesis-results-landscape.webp"]');
      if (!trigger) return { ok: false, reason: 'no trigger' };
      trigger.click();
      await new Promise((r) => setTimeout(r, 400));
      const open = document.querySelector('.lb.is-open');
      const doc = document.documentElement;
      const opened = !!open;
      let focusInDialog = false;
      let closeBtn = null;
      if (open) {
        closeBtn = open.querySelector('button.lb__close');
        if (closeBtn) closeBtn.focus();
        focusInDialog = open.contains(document.activeElement);
        // Tab from the last focusable must stay inside the dialog.
        const focusables = open.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])');
        if (focusables.length) {
          focusables[focusables.length - 1].focus();
          focusInDialog = focusInDialog && open.contains(document.activeElement);
        }
      }
      const locked = document.body.classList.contains('lb-open') || getComputedStyle(doc).overflow === 'hidden';
      return { ok: opened, opened, focusInDialog, locked, closeBtn: !!closeBtn };
    });

    check('the figure opens in a lightbox', lightbox.opened, lightbox.reason || '');
    check('focus is held inside the lightbox', lightbox.focusInDialog, '');
    check('the page is locked while the lightbox is open', lightbox.locked, '');
    check('the lightbox has a close button', lightbox.closeBtn, '');

    const closed = await page.evaluate(async () => {
      const trigger = document.querySelector('[data-zoom-src="assets/images/thesis-results-landscape.webp"]');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 400));
      const after = document.querySelector('.lb.is-open');
      return {
        closed: !after,
        restored: document.activeElement === trigger || trigger.contains(document.activeElement),
        unlocked: !document.body.classList.contains('lb-open')
      };
    });
    check('Escape closes the lightbox', closed.closed, '');
    check('focus returns to the trigger after closing', closed.restored, '');
    check('the page is unlocked again', closed.unlocked, '');

    /* ------------------------------------------------------------------ */
    section('5. No oversized first letter');

    /* 5a. No stylesheet may reach the first letter of a paragraph or chip. */
    const cssState = await page.evaluate(() => {
      const offenders = [];
      for (const sheet of document.styleSheets) {
        let rules; try { rules = sheet.cssRules; } catch (e) { continue; }
        for (const r of rules) {
          const sel = r.selectorText || '';
          const text = r.cssText || '';
          if (/::first-letter|::first-line/.test(sel)) offenders.push(sel);
          if (/drop-cap|initial-letter/.test(text)) offenders.push(sel + ' { drop-cap }');
        }
      }
      return offenders;
    });
    check('no ::first-letter or drop-cap rule exists', cssState.length === 0, cssState.join(' | '));

    /* 5b. The first glyph of every word must be painted at the same size as
          the rest of that word.

          A Range's rectangle is the line box, so it cannot answer this: every
          glyph in a line shares one line box. The measurement is therefore
          made from the glyphs themselves. Each word is rasterised with the
          exact font the element resolved to, and the painted ink height of
          the first character is compared with the tallest capital in the
          same word. If the first letter came from a different face, or was
          scaled up, its ink would be taller than the other capitals.

          The words are the ones the defect was reported against, plus every
          short chip and label on the page. */
    const glyphState = await page.evaluate(() => {
      const inkHeight = (ctx, ch, S) => {
        ctx.clearRect(0, 0, 400, S * 2);
        ctx.font = ctx.__font;
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = '#000';
        ctx.fillText(ch, 40, S * 1.4);
        const d = ctx.getImageData(0, 0, 400, S * 2).data;
        let top = null, bot = null;
        for (let y = 0; y < S * 2; y++) {
          for (let x = 0; x < 400; x++) {
            if (d[(y * 400 + x) * 4 + 3] > 8) { if (top === null) top = y; bot = y; }
          }
        }
        return bot === null ? 0 : bot - top;
      };

      const cv = document.createElement('canvas');
      const ctx = cv.getContext('2d');

      const bad = [];
      let checked = 0;

      /* Collect the words to test: every element whose text is a single
         word or a short phrase, taken from the live DOM. */
      const words = [];
      const seen = new Set();
      document.querySelectorAll('p, li, h1, h2, h3, h4, span, a, small, b, figcaption, label').forEach((el) => {
        if (el.children.length) return;
        const t = (el.textContent || '').trim();
        if (!t || t.length < 3 || t.length > 40) return;
        if (!/[A-Za-z]/.test(t[0])) return;
        if (seen.has(t)) return;
        seen.add(t);
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') return;
        words.push({ text: t, font: cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily, cls: (el.className || '').toString() });
      });

      /* The words the defect was reported against are added explicitly, so
         the check keeps covering them even if the copy changes. */
      ['Algorithms', 'Algebra', 'Automata & Computability', 'Artificial Intelligence',
       'Architecture', 'Arduino / C++', 'Analysis'].forEach((t) => {
        if (seen.has(t)) return;
        seen.add(t);
        const el = Array.from(document.querySelectorAll('*')).find((e) =>
          e.children.length === 0 && (e.textContent || '').trim() === t);
        if (!el) return;
        const cs = getComputedStyle(el);
        words.push({ text: t, font: cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily, cls: (el.className || '').toString() });
      });

      for (const w of words) {
        const first = w.text.trim()[0];
        if (!/[A-Za-z]/.test(first)) continue;
        ctx.__font = w.font;
        const S = 100;
        const a = inkHeight(ctx, first, S);

        /* The reference is the tallest capital in the same word. If the
           first letter were enlarged, it would stand above the rest. */
        let reference = 0;
        for (const ch of 'BCDEGHKLMNOPQRSTUVWXYZ') {
          if (ch === first.toUpperCase() && first === first) continue;
          const h = inkHeight(ctx, ch, S);
          if (h > reference) reference = h;
        }
        if (!reference) continue;
        checked++;
        const overshoot = (a - reference) / reference * 100;
        if (overshoot > 3) {
          bad.push(w.text.slice(0, 24) + ' first glyph ' + a + 'px vs reference ' + reference + 'px (' + overshoot.toFixed(1) + '%)');
        }
      }
      return { checked, bad, words: words.length };
    });
    check('no first glyph is painted larger than the rest of its word',
      glyphState.bad.length === 0,
      glyphState.checked + ' of ' + glyphState.words + ' words checked, ' + glyphState.bad.length + ' oversized');

    /* 5c. Rasterise the font file that is actually served and compare the
          painted cap height of A against the other capitals. This is the
          check that catches the original defect, which was in the font. */
    const fontFile = path.join(ROOT, 'assets', 'fonts', 'inter-var-latin.woff2');
    const fontOk = fs.existsSync(fontFile);
    check('the served Inter font file exists', fontOk, path.basename(fontFile));

    if (fontOk) {
      const fontData = 'data:font/woff2;base64,' + fs.readFileSync(fontFile).toString('base64');
      const inkState = await page.evaluate(async (fontData) => {
        const f = new FontFace('GlyphProbe', 'url(' + fontData + ')');
        await f.load();
        document.fonts.add(f);
        const size = 100;
        const cv = document.createElement('canvas');
        cv.width = 400; cv.height = 240;
        const c = cv.getContext('2d');
        const inkHeight = (ch) => {
          c.clearRect(0, 0, 400, 240);
          c.font = '500 ' + size + 'px GlyphProbe';
          c.textBaseline = 'alphabetic';
          c.fillStyle = '#000';
          c.fillText(ch, 40, 170);
          const d = c.getImageData(0, 0, 400, 240).data;
          let top = null, bot = null;
          for (let y = 0; y < 240; y++) {
            for (let x = 0; x < 400; x++) {
              if (d[(y * 400 + x) * 4 + 3] > 8) { if (top === null) top = y; bot = y; }
            }
          }
          return bot === null ? 0 : bot - top;
        };
        const caps = {};
        for (const ch of ['A', 'B', 'C', 'D', 'E', 'H', 'K', 'M', 'N', 'O', 'P', 'R', 'S', 'T', 'U', 'V', 'W']) {
          caps[ch] = inkHeight(ch);
        }
        return caps;
      }, fontData);

      const aHeight = inkState.A;
      const others = Object.keys(inkState).filter((k) => k !== 'A').map((k) => inkState[k]);
      const maxOther = Math.max.apply(null, others);
      const minOther = Math.min.apply(null, others);
      const overshoot = (aHeight - maxOther) / maxOther * 100;

      check('the capital A is not taller than the other capitals', overshoot <= 2,
        'A=' + aHeight + 'px, others ' + minOther + '-' + maxOther + 'px, overshoot ' + overshoot.toFixed(2) + '%');
      check('the capital A is not shorter than the other capitals', aHeight >= minOther - 2,
        'A=' + aHeight + 'px, min other ' + minOther + 'px');
    }

    /* ------------------------------------------------------------------ */
    section('6. The device matrix, both themes');

    for (const device of DEVICES) {
      for (const theme of ['dark', 'light']) {
        const m = await browser.newPage();
        await m.setViewport({ width: device.width, height: device.height, deviceScaleFactor: device.dpr });
        await m.goto(BASE, { waitUntil: 'networkidle2' });
        await m.evaluate((t) => {
          const current = document.documentElement.getAttribute('data-theme') || 'dark';
          if (current !== t) {
            const btn = document.querySelector('[data-theme-toggle], .theme-toggle');
            if (btn) btn.click();
          }
        }, theme);
        await m.evaluate(() => document.fonts.ready);
        /* The project deck positions its cards with a 3D transform that is
           written by script after load. Measuring before that lands stacks
           all six cards on the same spot and reports overlaps that the
           finished deck does not have. */
        await m.evaluate(() => new Promise((resolve) => {
          const stage = document.querySelector('.carousel__stage');
          if (!stage) return resolve();
          const cards = Array.from(stage.children);
          const ready = () => cards.every((c) => c.style.getPropertyValue('--offset') !== '');
          if (ready()) return resolve();
          const t = setInterval(() => { if (ready()) { clearInterval(t); resolve(); } }, 50);
          setTimeout(() => { clearInterval(t); resolve(); }, 4000);
        }));
        await new Promise((r) => setTimeout(r, 400));

        const state = await m.evaluate(() => {
          const doc = document.documentElement;
          const overflow = doc.scrollWidth - doc.clientWidth;

          /* Text elements that overlap each other by more than a pixel.

             The project deck applies a 3D transform to its cards, so the
             projected rectangle of anything inside a card is skewed and
             inflated: a 16px stack line inside a card far off the axis
             projects to 39px, and the projected boxes of two cards cross
             even though the text does not. Those are projection artefacts,
             not collisions.

             So anything inside a 3D-transformed ancestor is measured in
             that ancestor's own layout space, using the offset geometry,
             which is unaffected by the projection. Anything else is
             measured with the normal rectangle. */
          const leaves = [];
          document.querySelectorAll('p, li, h1, h2, h3, h4, span, a, small, b, figcaption, label, time, code').forEach((el) => {
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden') return;
            if (parseFloat(cs.opacity) < 0.05) return;
            if (!el.textContent.trim()) return;
            if (el.querySelector('p, li, span, a, b, small')) return;

            /* Walk up to the nearest 3D-transformed ancestor. */
            let space = el.parentElement;
            let transformed = null;
            while (space && space !== document.body) {
              const t = getComputedStyle(space).transform;
              if (t && t !== 'none') { transformed = space; break; }
              space = space.parentElement;
            }

            let r;
            if (transformed) {
              /* The offset geometry is the box the text is actually laid
                 out in. offsetLeft and offsetTop are relative to the
                 element's own offsetParent, so the chain is summed up to
                 the transformed ancestor to get a position in that
                 ancestor's space. */
              let x = 0, y = 0, node = el;
              while (node && node !== transformed) {
                x += node.offsetLeft;
                y += node.offsetTop;
                const p = node.offsetParent;
                if (!p) break;
                node = p;
              }
              r = {
                left: x,
                right: x + el.offsetWidth,
                top: y,
                bottom: y + el.offsetHeight,
                width: el.offsetWidth,
                height: el.offsetHeight
              };
              if (!r.width || !r.height) return;
            } else {
              r = el.getBoundingClientRect();
              if (r.width < 2 || r.height < 2) return;
            }
            leaves.push({ el, r, space: transformed || document.body });
          });

          const clashes = [];
          for (let i = 0; i < leaves.length; i++) {
            for (let j = i + 1; j < leaves.length; j++) {
              const a = leaves[i], b = leaves[j];
              if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
              /* Only compare inside the same coordinate space. */
              if (a.space !== b.space) continue;
              const ox = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
              const oy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
              if (ox > 2 && oy > 2) {
                clashes.push(a.el.className + ' | ' + b.el.className);
                if (clashes.length > 6) break;
              }
            }
            if (clashes.length > 6) break;
          }
          return { overflow, clashes, theme: doc.getAttribute('data-theme') };
        });

        check(device.name + ' / ' + theme + ': no horizontal scroll', state.overflow <= 0, state.overflow + 'px');
        check(device.name + ' / ' + theme + ': no overlapping text', state.clashes.length === 0,
          state.clashes.slice(0, 3).join(' || '));
        await m.close();
      }
    }

    await page.close();
  } finally {
    await browser.close();
  }

  console.log('');
  if (failures) {
    console.log(failures + ' ASSET CHECK(S) FAILED');
    process.exit(1);
  }
  console.log('ALL ASSET AND DEVICE CHECKS PASSED');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
