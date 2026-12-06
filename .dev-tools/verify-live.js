/* Check the live site after a deployment.
 *
 * Run: node .dev-tools/verify-live.js [url]
 *
 * The same browser checks that run against the local build, applied to
 * the deployed URL: the header wordmark, the new portrait, the thesis
 * image and its lightbox, the project screenshots, the CV download, the
 * contact form, the console, the network, and the share preview.
 *
 * The browser is Microsoft Edge, headless, with its own temporary
 * profile. It is closed when the run ends.
 */
const fs = require('fs');
const path = require('path');
const { launchBrowser, closeBrowser } = require('./browser');

const TARGET = process.argv[2] || 'https://hrithiksilawat.vercel.app/';

let failures = 0;
function check(name, pass, detail) {
  console.log((pass ? '  PASS  ' : '  FAIL  ') + name + (detail ? '  [' + detail + ']' : ''));
  if (!pass) failures++;
}

/* The viewports the site is checked at. */
const VIEWPORTS = [
  { label: 'phone 390x844', w: 390, h: 844 },
  { label: 'tablet 820x1180', w: 820, h: 1180 },
  { label: 'laptop 1366x768', w: 1366, h: 768 },
  { label: 'desktop 1920x1080', w: 1920, h: 1080 }
];

(async () => {
  const browser = await launchBrowser({ protocolTimeout: 600000 });

  try {
    /* ---------------- The share preview ---------------- */
    console.log('\n--- Share preview ---');
    {
      const page = await browser.newPage();
      await page.goto(TARGET, { waitUntil: 'domcontentloaded', timeout: 60000 });
      const meta = await page.evaluate(() => {
        const get = (sel, attr) => {
          const el = document.querySelector(sel);
          return el ? (attr ? el.getAttribute(attr) : el.textContent) : null;
        };
        return {
          title: document.title,
          ogTitle: get('meta[property="og:title"]', 'content'),
          ogImage: get('meta[property="og:image"]', 'content'),
          ogUrl: get('meta[property="og:url"]', 'content'),
          description: get('meta[name="description"]', 'content'),
          themeColor: get('meta[name="theme-color"]', 'content'),
          jsonLd: get('script[type="application/ld+json"]')
        };
      });
      check('the title names the person', /Hrithik/.test(meta.title || ''), meta.title);
      check('og:title names the person', /Hrithik/.test(meta.title || '') &&
        /Hrithik/.test(meta.ogTitle || ''), meta.ogTitle);
      check('og:image is set', !!meta.ogImage, meta.ogImage);
      check('og:url is set', !!meta.ogUrl, meta.ogUrl);
      check('a description is set', !!meta.description,
        (meta.description || '').slice(0, 60) + '…');
      check('Schema.org JSON-LD is present', !!meta.jsonLd &&
        /Hrithik/.test(meta.jsonLd), meta.jsonLd ? 'present' : 'missing');
      await page.close();
    }

    /* ---------------- The share image actually resolves ---------------- */
    console.log('\n--- Share image ---');
    {
      const page = await browser.newPage();
      await page.goto(TARGET, { waitUntil: 'domcontentloaded', timeout: 60000 });
      const ogImage = await page.evaluate(() => {
        const el = document.querySelector('meta[property="og:image"]');
        return el ? el.getAttribute('content') : null;
      });
      if (ogImage) {
        const abs = ogImage.startsWith('http') ? ogImage : new URL(ogImage, TARGET).href;
        let ok = false, size = 0, type = '';
        try {
          const res = await page.goto(abs, { waitUntil: 'load', timeout: 60000 });
          const buf = await res.buffer();
          size = buf.length;
          type = res.headers()['content-type'] || '';
          ok = res.status() === 200 && size > 1000 && /image/i.test(type);
        } catch (e) {
          ok = false;
        }
        check('the share image loads', ok, size + ' bytes, ' + type);
      } else {
        check('the share image loads', false, 'no og:image');
      }
      await page.close();
    }

    /* ---------------- Every viewport, both themes ---------------- */
    for (const vp of VIEWPORTS) {
      console.log('\n--- ' + vp.label + ' ---');
      for (const theme of ['dark', 'light']) {
        const page = await browser.newPage();
        const consoleErrors = [];
        const failedRequests = [];
        page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
        page.on('pageerror', e => consoleErrors.push(e.message));
        page.on('requestfailed', r => failedRequests.push(r.url() + ' (' + (r.failure() || {}).errorText + ')'));
        page.on('response', r => { if (r.status() >= 400) failedRequests.push(r.url() + ' (' + r.status() + ')'); });

        await page.setViewport({ width: vp.w, height: vp.h, deviceScaleFactor: 1 });
        await page.goto(TARGET, { waitUntil: 'load', timeout: 90000 });
        await page.evaluate((t) => {
          document.documentElement.setAttribute('data-theme', t);
        }, theme);
        await new Promise(r => setTimeout(r, 1200));

        /* Every image on the page is loaded lazily, so each one has to be
           brought into the viewport before the browser will fetch it. A
           single scroll-through is not enough: an image inside the 3D
           carousel sits far off to the side, outside the horizontal
           bounds of the viewport, and a vertical scroll never reaches
           it. Each image is therefore scrolled to in turn — which is
           what a reader does — and then checked.

           An image that has not loaded after that is a broken one. */
        const imageState = await page.evaluate(async () => {
          const images = Array.from(document.images);

          /* Every image is brought into the viewport in turn. A single
             scroll-through is not enough: an image inside the 3D carousel
             sits far off to the side, outside the horizontal bounds of the
             viewport, and a vertical scroll never reaches it. Each image
             is therefore scrolled to in turn, which is what a reader
             does, and the browser is given a moment to start the fetch. */
          for (const img of images) {
            img.scrollIntoView({ block: 'center', behavior: 'instant' });
            await new Promise(r => setTimeout(r, 120));
          }

          /* Then wait for all of them to finish. */
          for (let i = 0; i < 60; i++) {
            if (images.every(img => img.complete)) break;
            await new Promise(r => setTimeout(r, 100));
          }
          window.scrollTo(0, 0);
          await new Promise(r => setTimeout(r, 300));

          const broken = [];
          const unloaded = [];
          for (const img of images) {
            if (!img.complete) unloaded.push(img.getAttribute('src'));
            else if (img.naturalWidth === 0) broken.push(img.getAttribute('src'));
          }
          return { total: images.length, broken, unloaded };
        });
        await new Promise(r => setTimeout(r, 500));



        const state = await page.evaluate((img) => {
          const header = document.querySelector('.nav__brand, .brand, header');
          const headerText = header ? (header.innerText || header.textContent || '').trim() : '';
          const portrait = document.querySelector('.hero__portrait img, img[src*="profile"]');
          const thesis = document.querySelector('img[src*="thesis"]');
          const cv = document.querySelector('a[href*="CV"], a[href*="cv"]');
          const projectShots = Array.from(document.querySelectorAll('.showcase__shot, .project img, img[src*="projects/"]'));
          const brokenShots = projectShots.filter(i => i.complete && i.naturalWidth === 0);
          return {
            headerText: headerText.slice(0, 60),
            portraitSrc: portrait ? portrait.getAttribute('src') : null,
            portraitLoaded: portrait ? (portrait.complete && portrait.naturalWidth > 0) : false,
            thesisSrc: thesis ? thesis.getAttribute('src') : null,
            thesisLoaded: thesis ? (thesis.complete && thesis.naturalWidth > 0) : false,
            cvHref: cv ? cv.getAttribute('href') : null,
            projectShotCount: projectShots.length,
            brokenShots: brokenShots.length,
            allImageCount: img.total,
            allBroken: img.broken.length,
            allUnloaded: img.unloaded.length,
            unloadedList: img.unloaded.join(', '),
            theme: document.documentElement.getAttribute('data-theme'),
            docWidth: document.documentElement.scrollWidth,
            winWidth: window.innerWidth,
            bodyText: document.body.innerText.length
          };
        }, imageState);


        check(theme + ': the header reads Hrithik', /Hrithik/.test(state.headerText),
          state.headerText);
        check(theme + ': the profile photo loads', state.portraitLoaded,
          state.portraitSrc || 'not found');
        check(theme + ': the thesis image loads', state.thesisLoaded,
          state.thesisSrc || 'not found');
        check(theme + ': the CV is linked', !!state.cvHref, state.cvHref || 'not found');
        check(theme + ': every project screenshot loads',
          state.brokenShots === 0 && state.projectShotCount > 0,
          state.projectShotCount + ' images, ' + state.brokenShots + ' broken');
        check(theme + ': every image on the page loads',
          state.allBroken === 0 && state.allUnloaded === 0,
          state.allImageCount + ' images, ' + state.allBroken + ' broken, ' +
          state.allUnloaded + ' still unloaded' +
          (state.unloadedList ? ' (' + state.unloadedList + ')' : ''));
        check(theme + ': no horizontal scroll', state.docWidth <= state.winWidth + 1,
          state.docWidth + ' vs ' + state.winWidth);
        check(theme + ': the page has content', state.bodyText > 2000,
          state.bodyText + ' characters');
        check(theme + ': no console errors', consoleErrors.length === 0,
          consoleErrors.slice(0, 2).join(' | '));
        check(theme + ': no failed requests', failedRequests.length === 0,
          failedRequests.slice(0, 3).join(' | '));


        await page.close();
      }
    }

    /* ---------------- The thesis lightbox ---------------- */
    console.log('\n--- Thesis lightbox ---');
    {
      const page = await browser.newPage();
      await page.setViewport({ width: 390, height: 844 });
      await page.goto(TARGET, { waitUntil: 'load', timeout: 90000 });
      await new Promise(r => setTimeout(r, 900));

      const opened = await page.evaluate(() => {
        const thesis = document.querySelector('img[src*="thesis"]');
        if (!thesis) return { ok: false, why: 'no thesis image' };
        const target = thesis.closest('a, button, [role="button"]') || thesis;
        target.click();
        return { ok: true };
      });
      await new Promise(r => setTimeout(r, 900));

      const state = await page.evaluate(() => {
        const dialog = document.querySelector('dialog[open], .lightbox[aria-hidden="false"], .lightbox.is-open, [role="dialog"]');
        const visible = dialog && (dialog.open || getComputedStyle(dialog).display !== 'none');
        return {
          hasDialog: !!dialog,
          visible: !!visible,
          hasImg: !!(dialog && dialog.querySelector('img')),
          text: dialog ? (dialog.innerText || '').slice(0, 60) : ''
        };
      });
      check('the thesis image opens a lightbox', state.hasDialog && state.visible,
        state.hasDialog ? (state.visible ? 'open' : 'present but hidden') : 'no dialog');
      check('the lightbox shows the image', state.hasImg);

      if (state.hasDialog) {
        /* Escape has to close it. */
        await page.keyboard.press('Escape');
        await new Promise(r => setTimeout(r, 500));
        const closed = await page.evaluate(() => {
          const dialog = document.querySelector('dialog[open], .lightbox[aria-hidden="false"], .lightbox.is-open, [role="dialog"]');
          if (!dialog) return true;
          return !(dialog.open || getComputedStyle(dialog).display !== 'none');
        });
        check('Escape closes the lightbox', closed);
      }
      await page.close();
    }

    /* ---------------- The contact form ---------------- */
    console.log('\n--- Contact form ---');
    {
      const page = await browser.newPage();
      await page.setViewport({ width: 390, height: 844 });
      const posts = [];
      page.on('request', r => {
        if (r.method() === 'POST') posts.push(r.url());
      });
      await page.goto(TARGET, { waitUntil: 'load', timeout: 90000 });
      await new Promise(r => setTimeout(r, 800));

      /* An empty submission must be refused with a message, and must not
         reach the form service. */
      const empty = await page.evaluate(() => {
        const form = document.querySelector('form');
        if (!form) return { ok: false, why: 'no form' };
        const button = form.querySelector('button[type="submit"], input[type="submit"]');
        if (button) button.click();
        else form.requestSubmit ? form.requestSubmit() : form.submit();
        return { ok: true };
      });
      await new Promise(r => setTimeout(r, 1200));

      const afterEmpty = await page.evaluate(() => {
        const form = document.querySelector('form');
        const status = form.querySelector('[role="status"], .form__status, .form-status, [aria-live]');
        return {
          statusText: status ? (status.textContent || '').trim() : '',
          hasStatus: !!status
        };
      });
      check('an empty submission shows a message',
        afterEmpty.hasStatus && afterEmpty.statusText.length > 0,
        afterEmpty.statusText || '(no status element)');
      check('an empty submission is not sent', posts.length === 0,
        posts.join(', ') || 'no POST');

      /* A well-formed submission has to reach the form service. */
      const filled = await page.evaluate(() => {
        const form = document.querySelector('form');
        const set = (name, value) => {
          const el = form.querySelector('[name="' + name + '"]');
          if (!el) return false;
          const proto = el.tagName === 'TEXTAREA'
            ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
          Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        };
        const ok = set('name', 'Test Reader') &&
          set('email', 'reader@example.com') &&
          set('message', 'A verification message from the deployment check.');
        const button = form.querySelector('button[type="submit"], input[type="submit"]');
        if (button) button.click();
        return { ok };
      });
      await new Promise(r => setTimeout(r, 2500));
      check('a complete submission reaches the form service',
        posts.some(u => /web3forms/i.test(u)),
        posts.join(', ') || 'no POST  (filled=' + filled.ok + ')');

      await page.close();
    }

    /* ---------------- The CV downloads ---------------- */
    console.log('\n--- CV ---');
    {
      const page = await browser.newPage();
      await page.goto(TARGET, { waitUntil: 'domcontentloaded', timeout: 60000 });
      const href = await page.evaluate(() => {
        const a = document.querySelector('a[href*="CV"], a[href*="cv"]');
        return a ? a.getAttribute('href') : null;
      });
      if (href) {
        const abs = href.startsWith('http') ? href : new URL(href, TARGET).href;

        /* The file has to be fetched as bytes. Navigating a page to a PDF
           opens the browser's built-in viewer, which answers with the
           viewer's own document rather than with the file, so the
           response body would be the viewer and not the PDF. */
        const bytes = await page.evaluate(async (url) => {
          const res = await fetch(url, { cache: 'no-store' });
          const buf = await res.arrayBuffer();
          const head = new Uint8Array(buf.slice(0, 5));
          return {
            status: res.status,
            type: res.headers.get('content-type') || '',
            length: buf.byteLength,
            magic: String.fromCharCode.apply(null, Array.from(head))
          };
        }, abs);

        const isPdf = bytes.magic === '%PDF-';
        check('the CV downloads as a PDF', bytes.status === 200 && isPdf &&
          bytes.length > 10000,
          bytes.status + ', ' + bytes.length + ' bytes, ' + bytes.type +
          ', magic "' + bytes.magic + '"');
      } else {
        check('the CV downloads', false, 'no link found');

        check('the CV downloads', false, 'no link found');
      }
      await page.close();
    }

    /* ---------------- No leftover old content ---------------- */
    console.log('\n--- Old content ---');
    {
      const page = await browser.newPage();
      await page.goto(TARGET, { waitUntil: 'load', timeout: 90000 });
      await new Promise(r => setTimeout(r, 800));
      const text = await page.evaluate(() => document.body.innerText);
      check('the music player is gone', !/youtube|youtu\.be/i.test(text) &&
        !/listen on spotify|open in spotify/i.test(text));
      const music = await page.evaluate(() =>
        document.querySelectorAll('iframe[src*="youtube"], iframe[src*="spotify"], [data-youtube], .music, .player, #music').length);
      check('no music or YouTube element remains', music === 0, music + ' found');

      const oldAssets = await page.evaluate(() => {
        const bad = [];
        for (const el of document.querySelectorAll('[src],[href]')) {
          const u = el.getAttribute('src') || el.getAttribute('href') || '';
          /* The old site kept its images in a top-level `images/` folder
             and used `cse260` and `cse350` for the laboratory entry that
             has since been removed. The new site uses `assets/images/`,
             where `images` is a folder name rather than a path segment,
             so the test looks for a segment that is exactly `images`. */
          const isOldFolder = u.split(/[?#]/)[0].split('/').indexOf('images') === 0;
          if (isOldFolder || /cse260|cse350/i.test(u)) bad.push(u);
        }
        return bad;
      });
      check('no old asset is referenced', oldAssets.length === 0, oldAssets.join(', ') || 'none');

      const dom = await page.evaluate(() => ({
        hasHero: !!document.querySelector('.hero'),
        brand: (document.querySelector('.nav__brand, .brand') || {}).innerText || ''
      }));
      check('the new hero is present', dom.hasHero);
      await page.close();
    }
  } finally {
    await closeBrowser(browser);
  }

  console.log(failures
    ? '\n' + failures + ' LIVE CHECK(S) FAILED'
    : '\nALL LIVE CHECKS PASSED');
  process.exit(failures ? 1 : 0);
})();
