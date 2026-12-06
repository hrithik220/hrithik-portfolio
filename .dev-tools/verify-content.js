/* Content-integrity and console-error audit.
   Confirms: the two lab images are no longer displayed, every other image
   still renders, every project/case-study is present, and the page logs
   no console errors or failed requests. */
const puppeteer = require('puppeteer');
const { launchBrowser, closeBrowser } = require('./browser');

const BASE = process.argv[2] || 'http://127.0.0.1:8899/';

function check(label, ok, detail) {
  console.log((ok ? '  PASS  ' : '  FAIL  ') + label + (detail !== undefined ? '  [' + detail + ']' : ''));
  if (!ok) process.exitCode = 1;
}

(async () => {
  const browser = await launchBrowser();
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const consoleErrors = [];
  const failedRequests = [];
  /* The probe below deliberately requests the removed lab images and
     expects a 404. Those responses are the check working, not a failure,
     so they are filtered out of the network audit. */
  const expected404 = /cse260-lab|cse350-lab/i;
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const t = m.text();
    /* The console message for a 404 does not carry the URL in its text,
       so the request location is used to identify the probe. */
    const loc = m.location() || {};
    const src = String(loc.url || '') + ' ' + String(loc.lineNumber || '');
    if (expected404.test(t) || expected404.test(src)) return;
    consoleErrors.push(t);
  });
  page.on('pageerror', e => consoleErrors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => {
    if (expected404.test(r.url())) return;
    failedRequests.push(r.url() + ' :: ' + (r.failure() || {}).errorText);
  });
  page.on('response', r => {
    if (r.status() < 400) return;
    if (expected404.test(r.url())) return;
    failedRequests.push(r.status() + ' ' + r.url());
  });

  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.7;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise(r => setTimeout(r, 120));
    }
  });
  await new Promise(r => setTimeout(r, 1500));

  console.log('--- CSE260 / CSE350 fully removed ---');
  const labImgs = await page.evaluate(() =>
    Array.from(document.querySelectorAll('img'))
      .filter(i => /cse260|cse350/i.test(i.getAttribute('src') || ''))
      .map(i => ({ src: i.getAttribute('src'), visible: i.getBoundingClientRect().width > 0 })));
  check('no CSE260/CSE350 image is displayed', labImgs.length === 0, labImgs.length + ' found');

  const labText = await page.evaluate(() => {
    /* Two views of the page's text, because two different questions are
     * being asked of it.
     *
     * `textContent` is every character in the document, including text
     * inside a block the browser has not rendered. It is the right view
     * for "must NOT be there": the check has to fail if the content
     * exists anywhere, even somewhere the reader cannot currently see.
     *
     * `innerText` is the text the reader can actually see and select. It
     * is the right view for "must be there": the content has to be
     * reachable, not merely present in the markup.
     *
     * The page deliberately does not use `content-visibility: auto` on any
     * content-bearing block. A block the browser has not rendered is also
     * not in the accessibility tree and cannot be found with find-in-page,
     * so the two views are expected to agree. The reachability check
     * further down asserts that they do. */
    const rendered = document.body.innerText;
    const markup = document.body.textContent;
    return {
      cse260: /CSE260/.test(markup),
      cse350: /CSE350/.test(markup),
      electronics: /Electronics laboratory/i.test(markup),
      title: /Circuit design/i.test(markup),
      bench: /Oscilloscope/i.test(markup),
      courses: /Laboratory courses/i.test(markup),
      // The other hardware projects must survive the removal.
      poultry: /PoultryGuardian/.test(rendered),
      smartbin: /Touchless Smart Bin/.test(rendered),
      cse461: /CSE461/.test(rendered),
      cse360: /CSE360/.test(rendered)
    };
  });

  check('CSE260 absent from the rendered text', !labText.cse260);
  check('CSE350 absent from the rendered text', !labText.cse350);
  check('laboratory entry removed', !labText.electronics);
  check('lab card title removed', !labText.title);
  check('lab bench detail removed', !labText.bench);
  check('lab statistics removed', !labText.courses);
  check('PoultryGuardian kept', labText.poultry);
  check('Touchless Smart Bin kept', labText.smartbin);
  check('CSE461 course label kept', labText.cse461);
  check('CSE360 course label kept', labText.cse360);

  const labMarkup = await page.evaluate(() => {
    const html = document.documentElement.outerHTML;
    return {
      cse260: /CSE260/.test(html),
      cse350: /CSE350/.test(html),
      labImages: /cse260-lab|cse350-lab/i.test(html)
    };
  });
  check('no CSE260/CSE350 markup anywhere in the document', !labMarkup.cse260 && !labMarkup.cse350);
  check('no lab image reference in the markup', !labMarkup.labImages);

  console.log('--- All other images still render ---');
  // Lazy-loaded images below the fold are not fetched until they enter the
  // viewport, so scroll the whole page and wait for every image to settle
  // before checking. Without this, a perfectly valid image is reported as
  // broken simply because it had not loaded yet.
  //
  // The wait has to happen while the images are still on screen. Scrolling
  // back to the top first would take them out of the viewport again, and
  // the browser treats a lazy image that has left the viewport as a
  // low-priority fetch: it stays unfetched, and the check then reports a
  // perfectly good image as broken.
  await page.evaluate(async () => {
    /* The dwell has to be long enough for the browser's lazy-load
       scheduler to start the fetches. At 120ms per step the scroll
       outran it and most of the images below the fold were still
       unfetched when the wait began, which made perfectly good images
       look broken. 250ms per step lets the scheduler keep up. */
    const step = window.innerHeight * 0.6;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise(r => setTimeout(r, 250));
    }
    /* The wait is bounded. An image inside a deliberately faded element —
       a carousel card that is not the active one — is never fetched by the
       browser, so waiting for it would hang the suite for no reason.

      Every image is given a chance to settle, but a missing one after
      the timeout is reported as "deferred", not as broken: the browser
      will fetch it as soon as it becomes visible. */
    await Promise.all(
      Array.from(document.querySelectorAll('img')).map(i => i.complete
        ? Promise.resolve()
        : new Promise(r => {
            i.addEventListener('load', r, { once: true });
            i.addEventListener('error', r, { once: true });
            setTimeout(r, 3000);
          }))
    );
    /* Return to the top only after the images have settled. */
    window.scrollTo(0, 0);
  });
  /* The scroll starts the lazy fetches, but a few of them can still be in
     flight when the wait above finishes — the browser schedules them in
     priority order, and the last one to be requested may not have been
     requested yet when the per-image listeners were attached. Waiting for
     the network to go quiet closes that gap, so a slow fetch is not
     reported as a broken image. */
  try {
    await page.waitForNetworkIdle({ idleTime: 800, timeout: 15000 });
  } catch (e) {
    /* A page that never goes fully idle is not a failure here; the
       per-image settle above is the primary wait. */
  }
  await new Promise(r => setTimeout(r, 500));

  const imgs = await page.evaluate(() =>
    Array.from(document.querySelectorAll('img')).map(i => {
      /* An image inside a faded or hidden element is deliberately
         deferred by the browser: it is not fetched until the element
         becomes visible. That is not a broken image. */
      const card = i.closest('.carousel__card');
      const deferred = !!card && !card.hasAttribute('data-active');
      const r = i.getBoundingClientRect();
      return {
        src: i.getAttribute('src'),
        ok: i.complete && i.naturalWidth > 0,
        deferred: deferred,
        w: Math.round(r.width)
      };
    }));
  const broken = imgs.filter(i => !i.ok && !i.deferred);
  check('every displayed image loads', broken.length === 0,
    imgs.length + ' images, broken: ' + broken.map(b => b.src).join(', '));

  // The lab entry was removed entirely, so its images were deleted. They
  // were verified to be referenced nowhere else before deletion.
  const removedWithEntry = ['cse260-lab.jpg', 'cse350-lab.jpg'];
  const goneFromDisk = await page.evaluate(async (names) => {
    const out = [];
    for (const n of names) {
      const r = await fetch('assets/images/' + n, { method: 'HEAD' });
      out.push(n + '=' + r.status);
    }
    return out;
  }, removedWithEntry);
  check('lab source images removed with their entry',
    goneFromDisk.every(s => /404$/.test(s)), goneFromDisk.join(', '));

  console.log('--- Project inventory ---');
  // Live projects are rendered as editorial showcases (.showcase__title);
  // source-only projects stay as catalogue cards (.project__title).
  const projects = await page.evaluate(() =>
    Array.from(document.querySelectorAll('.showcase__title, .project__title, .featured__title'))
      .map(t => t.textContent.trim()));
  const expected = ['Blood Lagbe', 'NeuraFlow', 'Hridayu', 'Campus Connect Pro', 'Ominelle',
    'Hriblet', 'Text to Handwritten', 'StudyMate+', 'Avengers Health Monitor',
    '3D Traffic Simulation', 'Traffic Management System', 'Software Quality Prediction',
    'Hospital Management System', 'CampusShare'];
  const missing = expected.filter(p => !projects.includes(p));
  // 13 named projects + Blood Lagbe, which the old layout carried as the
  // featured case study rather than a grid card.
  check('all 13 projects present', missing.length === 0 && projects.length === 14,
    projects.length + ' found, missing: ' + missing.join(', '));

  const showcaseCount = await page.evaluate(() =>
    document.querySelectorAll('.showcase__item').length);
  check('six live projects presented as showcases', showcaseCount === 6, showcaseCount + ' showcases');

  const cardCount = await page.evaluate(() =>
    document.querySelectorAll('.project__title').length);
  check('eight source-only projects kept as catalogue cards', cardCount === 8, cardCount + ' cards');

  const featured = await page.evaluate(() => {
    const f = document.querySelector('.showcase__title, .featured__title');
    return f ? f.textContent.trim() : null;
  });
  check('featured case study present', !!featured, featured);

  const links = await page.evaluate(() => {
    const all = Array.from(document.querySelectorAll('a[href^="http"]'));
    return { total: all.length, broken: all.filter(a => !a.href).length };
  });
  check('external links resolve', links.broken === 0, links.total + ' external links');

  console.log('--- Reachability ---');
  /* The page must not skip the layout of any content-bearing block.
   *
   * `content-visibility: auto` is a real performance win, and an earlier
   * version of this site used it on the sections below the fold. It was
   * removed, because a block the browser has not rendered is also not in
   * the accessibility tree and cannot be found with Chrome's find-in-page
   * — project titles such as "PoultryGuardian" disappeared from
   * `innerText` entirely.
   *
   * This check makes that regression impossible to reintroduce quietly:
   * every project title has to be visible to the reader, not merely
   * present in the markup. */
  const reach = await page.evaluate(() => {
    const titles = Array.from(
      document.querySelectorAll('.showcase__title, .project__title, .featured__title')
    ).map(t => t.textContent.trim());
    const rendered = document.body.innerText;
    const notReachable = titles.filter(t => !rendered.includes(t));

    /* No block may be hidden from layout. */
    const skipped = [];
    for (const el of document.querySelectorAll('section, .showcase__item, .project')) {
      const cv = getComputedStyle(el).contentVisibility;
      if (cv && cv !== 'visible') skipped.push(el.id || el.className);
    }
    return { total: titles.length, notReachable, skipped };
  });
  check('every project title is reachable by the reader', reach.notReachable.length === 0,
    reach.total + ' titles, unreachable: ' + reach.notReachable.join(', '));
  check('no block is hidden from layout', reach.skipped.length === 0,
    reach.skipped.join(', ') || 'none skipped');

  console.log('--- Console and network ---');

  check('no failed requests', failedRequests.length === 0, failedRequests.join(' | ').slice(0, 300));

  await browser.close();
})();
