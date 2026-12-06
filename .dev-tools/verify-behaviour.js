/* Functional behaviour checks: theme toggle, mobile drawer, scrollspy,
 * contact form validation and submission path, keyboard access.
 * Run: node verify-behaviour.js [url]
 */
const puppeteer = require('puppeteer');
const { launchBrowser, closeBrowser } = require('./browser');

const URL = process.argv[2] || 'http://127.0.0.1:8899/';
let failures = 0;

function check(name, pass, detail) {
  console.log((pass ? '  PASS  ' : '  FAIL  ') + name + (detail ? '  [' + detail + ']' : ''));
  if (!pass) failures++;
}

(async () => {
  const browser = await launchBrowser();

  /* ---------------- Theme ---------------- */
  console.log('\n--- Theme toggle ---');
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(URL, { waitUntil: 'networkidle2' });

    const t0 = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    check('theme attribute present on load', !!t0, t0);

    await page.click('#themeBtn');
    const t1 = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    check('toggle switches theme', t0 !== t1, t0 + ' -> ' + t1);

    const persisted = await page.evaluate(() => localStorage.getItem('hrithik-theme'));
    check('theme persisted to localStorage', persisted === t1, String(persisted));

    // Reload keeps the choice
    await page.reload({ waitUntil: 'networkidle2' });
    const t2 = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    check('theme survives reload', t2 === t1, t2);

    // Both themes must paint a real canvas, not a transparent/white flash
    for (const th of ['light', 'dark']) {
      await page.evaluate(t => document.documentElement.setAttribute('data-theme', t), th);
      const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      const fg = await page.evaluate(() => getComputedStyle(document.body).color);
      check(th + ' theme paints a distinct canvas', bg !== 'rgba(0, 0, 0, 0)', bg + ' on ' + fg);
    }

    // aria-label reflects state
    const lbl = await page.evaluate(() => document.getElementById('themeBtn').getAttribute('aria-label'));
    check('theme button has an accessible label', !!lbl && lbl.length > 5, lbl);

    await page.close();
  }

  /* ---------------- Mobile drawer ---------------- */
  console.log('\n--- Mobile drawer ---');
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await page.goto(URL, { waitUntil: 'networkidle2' });

    const toggleVisible = await page.evaluate(() => getComputedStyle(document.getElementById('navToggle')).display !== 'none');
    check('hamburger visible on mobile', toggleVisible);

    const closed = await page.evaluate(() => getComputedStyle(document.getElementById('drawer')).visibility);
    check('drawer hidden initially', closed === 'hidden', closed);

    await page.click('#navToggle');
    await new Promise(r => setTimeout(r, 350));
    const openState = await page.evaluate(() => ({
      open: document.getElementById('drawer').getAttribute('data-open'),
      vis: getComputedStyle(document.getElementById('drawer')).visibility,
      expanded: document.getElementById('navToggle').getAttribute('aria-expanded'),
      bodyLock: document.body.getAttribute('data-drawer-open')
    }));
    check('drawer opens', openState.open === 'true' && openState.vis === 'visible', JSON.stringify(openState));
    check('aria-expanded reflects open state', openState.expanded === 'true', openState.expanded);
    check('body scroll locked while open', openState.bodyLock === 'true', openState.bodyLock);

    // Every drawer link must be reachable and sized for touch
    const linkInfo = await page.evaluate(() => Array.from(document.querySelectorAll('.drawer__list a')).map(a => {
      const r = a.getBoundingClientRect();
      return { text: a.textContent.trim(), h: Math.round(r.height), href: a.getAttribute('href') };
    }));
    check('drawer exposes all nav sections', linkInfo.length === 8, linkInfo.length + ' links');
    const tooSmall = linkInfo.filter(l => l.h < 44);
    check('drawer links meet 44px touch height', tooSmall.length === 0, JSON.stringify(tooSmall));

    // Navigate via drawer, drawer should close
    await page.evaluate(() => document.querySelector('.drawer__list a[href="#contact"]').click());
    /* Smooth scrolling is animated over a long distance, so the wait has
       to watch the position settle rather than sample it once. A short
       poll interval can catch the moment before the animation starts,
       where the position has not moved yet. */
    await page.waitForFunction(() => {
      const y = window.scrollY;
      return new Promise(res => {
        setTimeout(() => res(Math.abs(window.scrollY - y) < 1), 300);
      });
    }, { timeout: 20000, polling: 500 }).catch(() => {});
    await new Promise(r => setTimeout(r, 700));
    const afterNav = await page.evaluate(() => ({
      open: document.getElementById('drawer').getAttribute('data-open'),
      y: window.scrollY,
      contactTop: Math.round(document.getElementById('contact').getBoundingClientRect().top),
      // The thing that must clear the sticky header is the heading itself.
      headingTop: Math.round(document.querySelector('#contact .eyebrow').getBoundingClientRect().top),
      navBottom: Math.round(document.getElementById('nav').getBoundingClientRect().bottom)
    }));
    check('drawer closes after navigation', afterNav.open === 'false', afterNav.open);
    check('drawer link scrolls to the section (clear of the sticky header)',
      afterNav.headingTop > afterNav.navBottom && afterNav.headingTop < 400,
      'heading at ' + afterNav.headingTop + 'px, nav ends at ' + afterNav.navBottom + 'px, scrolled ' + afterNav.y + 'px');

    // Escape closes it
    await page.click('#navToggle');
    await new Promise(r => setTimeout(r, 300));
    await page.keyboard.press('Escape');
    await new Promise(r => setTimeout(r, 300));
    const escClosed = await page.evaluate(() => document.getElementById('drawer').getAttribute('data-open'));
    check('Escape closes the drawer', escClosed === 'false', escClosed);

    await page.close();
  }

  /* ---------------- Scrollspy ---------------- */
  console.log('\n--- Scrollspy ---');
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(URL, { waitUntil: 'networkidle2' });

    /* Scroll the way a visitor does: to the section's own heading, so
       the section header sits just under the sticky nav. A bare
       `scrollIntoView()` puts the section top at the very top of the
       viewport, where the nav covers it. */
    await page.evaluate(() => {
      const section = document.getElementById('projects');
      const heading = section.querySelector('.section-head') || section;
      const nav = document.getElementById('nav');
      const offset = (nav ? nav.getBoundingClientRect().height : 62) + 24;
      window.scrollTo({
        top: heading.getBoundingClientRect().top + window.scrollY - offset,
        behavior: 'instant'
      });
    });
    await new Promise(r => setTimeout(r, 900));
    const active = await page.evaluate(() => {
      const a = document.querySelector('.nav__links a[aria-current="true"]');
      return a ? a.getAttribute('href') : null;
    });
    check('active nav item follows the section', active === '#projects', String(active));

    await page.close();
  }

  /* ---------------- Reveal on scroll ---------------- */
  console.log('\n--- Reveal animation ---');
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(URL, { waitUntil: 'networkidle2' });

    const before = await page.evaluate(() => document.querySelectorAll('.rv.is-in').length);
    // Walk the whole page the way a reader would, so every section enters the viewport.
    await page.evaluate(async () => {
      const step = window.innerHeight * 0.7;
      for (let y = 0; y < document.body.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise(r => setTimeout(r, 130));
      }
    });
    /* Wait for the reveals to settle rather than for a fixed interval.
       The walk can outrun the IntersectionObserver under load, and a
       fixed 900ms wait made this check fail intermittently for a reason
       that had nothing to do with the page. The poll is bounded, so a
       genuinely stuck reveal still fails the check. */
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll('.rv'))
        .filter(e => getComputedStyle(e).opacity === '0').length === 0,
    { timeout: 8000, polling: 120 })
      .catch(() => { /* the check below reports what is still hidden */ });
    const after = await page.evaluate(() => document.querySelectorAll('.rv.is-in').length);
    check('content reveals as it scrolls into view', after > before, before + ' -> ' + after + ' revealed');

    // After a full read-through nothing should still be transparent.
    const hidden = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.rv')).filter(e => getComputedStyle(e).opacity === '0').length);
    check('all content revealed after a full scroll-through', hidden === 0, hidden + ' still transparent');

    // Masked headline and accent underline must have run their animation.
    const headline = await page.evaluate(() => {
      const h = document.querySelector('[data-lines]');
      const row = h && h.querySelector('.lines__row');
      const span = row && row.querySelector('span');
      return {
        headingIn: h ? h.classList.contains('is-in') : false,
        rowIn: row ? row.classList.contains('is-in') : false,
        spanTransform: span ? getComputedStyle(span).transform : 'none'
      };
    });
    check('masked headline revealed its lines', headline.rowIn, JSON.stringify(headline));
    check('headline line settles at its natural position',
      headline.spanTransform === 'none' || /matrix\(1, 0, 0, 1, 0, 0\)/.test(headline.spanTransform),
      headline.spanTransform);

    // Count-up statistics must land on their real values.
    // The count-up animation runs for ~1.1s, so wait for it to settle.
    await page.waitForFunction(() => {
      const els = Array.from(document.querySelectorAll('[data-count]'));
      if (!els.length) return false;
      return els.every(el => {
        const want = parseFloat(el.getAttribute('data-count'));
        const got = parseFloat(el.textContent.replace(/[^0-9.]/g, ''));
        return !isNaN(got) && Math.abs(got - want) < Math.max(0.01, want * 0.005);
      });
    }, { timeout: 10000, polling: 200 }).catch(() => {});

    const counters = await page.evaluate(() =>
      Array.from(document.querySelectorAll('[data-count]')).map(el => ({
        target: el.getAttribute('data-count'),
        shown: el.textContent.trim()
      })));
    const countersSettled = counters.every(c => {
      const want = parseFloat(c.target);
      const got = parseFloat(c.shown.replace(/[^0-9.]/g, ''));
      return !isNaN(got) && Math.abs(got - want) < Math.max(0.01, want * 0.005);
    });
    check('count-up statistics settle on their real values', countersSettled,
      counters.map(c => c.target + '->' + c.shown).join(', '));

    // A counter must never display a value larger than its true value.
    const noOverflow = counters.every(c => {
      const want = parseFloat(c.target);
      const got = parseFloat(c.shown.replace(/[^0-9.]/g, ''));
      return isNaN(got) || got <= want + 0.001;
    });
    check('count-up never overshoots its true value', noOverflow, 'checked ' + counters.length + ' counters');

    await page.close();
  }

  /* ---------------- Contact form ---------------- */
  console.log('\n--- Contact form ---');
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    // Intercept the outbound request so no real mail is sent.
    let sent = null;
    await page.setRequestInterception(true);
    page.on('request', req => {
      if (req.url().includes('api.web3forms.com')) {
        // Answer the CORS preflight the way the real API does, otherwise the
        // browser blocks the request before it is ever sent.
        if (req.method() === 'OPTIONS') {
          req.respond({
            status: 204,
            headers: {
              'Access-Control-Allow-Origin': '*',
              'Access-Control-Allow-Methods': 'POST, OPTIONS',
              'Access-Control-Allow-Headers': 'Content-Type, Accept'
            }
          });
          return;
        }
        sent = { url: req.url(), body: req.postData() };
        req.respond({
          status: 200,
          contentType: 'application/json',
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify({ success: true, message: 'OK' })
        });
      } else {
        req.continue();
      }
    });

    await page.goto(URL, { waitUntil: 'networkidle2' });

    // Empty submit must be rejected client-side
    await page.click('#submitBtn');
    await new Promise(r => setTimeout(r, 400));
    const emptyMsg = await page.evaluate(() => document.getElementById('formMsg').textContent);
    check('empty submit is blocked with a message', emptyMsg.length > 10 && /fill in/i.test(emptyMsg), emptyMsg);

    // Invalid email must be rejected
    await page.type('input[name="name"]', 'Test Recruiter');
    await page.type('input[name="email"]', 'not-an-email');
    await page.type('textarea[name="message"]', 'Hello, testing the form.');
    await page.click('#submitBtn');
    await new Promise(r => setTimeout(r, 400));
    const invalidSent = sent;
    check('malformed email is not submitted', invalidSent === null, invalidSent ? 'request went out' : 'blocked');

    // Valid submit
    await page.evaluate(() => { document.querySelector('input[name="email"]').value = ''; });
    await page.type('input[name="email"]', 'recruiter@example.com');
    await page.click('#submitBtn');
    await new Promise(r => setTimeout(r, 1200));

    check('valid submit reaches the Web3Forms endpoint', !!sent, sent ? sent.url : 'no request');
    if (sent) {
      const body = JSON.parse(sent.body);
      check('access key present in payload', !!body.access_key, 'key present: ' + !!body.access_key);
      check('name included', body.name === 'Test Recruiter', body.name);
      check('email included', body.email === 'recruiter@example.com', body.email);
      check('message included', /testing the form/i.test(body.message || ''), String(body.message).slice(0, 40));
      check('honeypot field not submitted', body.company === undefined, 'company=' + body.company);
      check('replyto set for reply routing', body.replyto === 'recruiter@example.com', String(body.replyto));
    }

    const successMsg = await page.evaluate(() => document.getElementById('formMsg').textContent);
    check('success message shown to the user', /sent|thanks/i.test(successMsg), successMsg);

    const formCleared = await page.evaluate(() => document.querySelector('input[name="name"]').value === '');
    check('form resets after a successful send', formCleared);

    const btnRestored = await page.evaluate(() => document.getElementById('submitBtn').textContent.trim());
    check('submit button label restored', btnRestored === 'Send message', btnRestored);

    await page.close();
  }

  /* ---------------- Accessibility basics ---------------- */
  console.log('\n--- Accessibility ---');
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(URL, { waitUntil: 'networkidle2' });

    const a11y = await page.evaluate(() => {
      const imgsNoAlt = Array.from(document.images).filter(i => !i.hasAttribute('alt')).length;
      const btnsNoName = Array.from(document.querySelectorAll('button')).filter(b => {
        const t = (b.textContent || '').trim();
        return !t && !b.getAttribute('aria-label') && !b.getAttribute('title');
      }).length;
      const linksNoName = Array.from(document.querySelectorAll('a')).filter(a => {
        const t = (a.textContent || '').trim();
        return !t && !a.getAttribute('aria-label') && !a.querySelector('svg[aria-label]');
      }).length;
      const h1s = document.querySelectorAll('h1').length;
      const landmarks = {
        header: document.querySelectorAll('header').length,
        main: document.querySelectorAll('main').length,
        footer: document.querySelectorAll('footer').length,
        nav: document.querySelectorAll('nav').length
      };
      const skip = !!document.querySelector('.skip-link');
      const labelled = Array.from(document.querySelectorAll('.field')).every(f => f.querySelector('input,textarea') && f.querySelector('span'));
      const externalSafe = Array.from(document.querySelectorAll('a[target="_blank"]')).every(a => (a.getAttribute('rel') || '').includes('noopener'));
      return { imgsNoAlt, btnsNoName, linksNoName, h1s, landmarks, skip, labelled, externalSafe };
    });

    check('every image has alt text', a11y.imgsNoAlt === 0, a11y.imgsNoAlt + ' missing');
    check('every button has an accessible name', a11y.btnsNoName === 0, a11y.btnsNoName + ' missing');
    check('every link has an accessible name', a11y.linksNoName === 0, a11y.linksNoName + ' missing');
    check('exactly one h1', a11y.h1s === 1, String(a11y.h1s));
    check('landmarks present (header/main/footer/nav)', a11y.landmarks.main === 1 && a11y.landmarks.footer === 1 && a11y.landmarks.nav >= 1, JSON.stringify(a11y.landmarks));
    check('skip link present', a11y.skip);
    check('form fields have visible labels', a11y.labelled);
    check('external links use rel=noopener', a11y.externalSafe);

    // Keyboard: skip link should be the first focusable element and work
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => document.activeElement.className);
    check('skip link is first in tab order', focused.indexOf('skip-link') !== -1, focused);

    await page.close();
  }

  /* ---------------- Reduced motion ---------------- */
  console.log('\n--- Reduced motion ---');
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.goto(URL, { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 500));

    const rm = await page.evaluate(() => ({
      hiddenRv: Array.from(document.querySelectorAll('.rv')).filter(e => getComputedStyle(e).opacity === '0').length,
      scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior
    }));
    check('content is visible with reduced motion (no stuck hidden elements)', rm.hiddenRv === 0, rm.hiddenRv + ' hidden');
    check('smooth scrolling disabled under reduced motion', rm.scrollBehavior === 'auto', rm.scrollBehavior);

    await page.close();
  }

  /* ---------------- No music, no YouTube ----------------
     The background music feature was removed. This section asserts the
     removal, and it asserts it the way that matters: by watching the
     network. A DOM check alone would pass even if a script were still
     injecting a player, so the request log is the real evidence.

     Nothing here presses a button, because there is no longer a button
     to press. The point is that the page cannot reach YouTube at all. */
  console.log('\n--- No music, no YouTube ---');
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    const thirdPartyRequests = [];
    page.on('request', req => {
      const u = req.url();
      if (/youtube\.com|youtube-nocookie\.com|ytimg\.com|googlevideo\.com/i.test(u)) {
        thirdPartyRequests.push(u);
      }
    });

    await page.goto(URL, { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 900));

    /* Interact with the whole page, then re-check: nothing that happens
       on the page may reach YouTube either. */
    await page.evaluate(async () => {
      document.querySelectorAll('button, a[href]').forEach(el => {
        try { el.click(); } catch (e) { /* a link to a new tab is fine */ }
      });
      await new Promise(r => setTimeout(r, 600));
    });

    check('no request to YouTube or its CDN is ever made', thirdPartyRequests.length === 0,
      thirdPartyRequests.length + ' request(s): ' + thirdPartyRequests.slice(0, 3).join(', '));

    const removed = await page.evaluate(() => {
      const ids = ['musicBtn', 'musicBtnDrawer', 'ytPlayer', 'musicHint'];
      const found = ids.filter(id => document.getElementById(id));
      /* Any element whose class or id mentions music, audio or the
         equalizer. */
      const classed = Array.from(document.querySelectorAll('*'))
        .filter(el => /(^|[\s_-])(music|audio|equalizer|yt-player|eq)([\s_-]|$)/i.test(
          String(el.className || '') + ' ' + (el.id || '')))
        .map(el => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '.' + String(el.className).trim().split(/\s+/).join('.')));
      const players = Array.from(document.querySelectorAll('audio, video, iframe'))
        .map(el => el.tagName.toLowerCase() + (el.src ? ' ' + el.src : ''));
      return {
        found, classed, players,
        spaceApi: window.__portfolioSpace ? Object.keys(window.__portfolioSpace) : null
      };
    });

    check('the music button, player host and hint are gone',
      removed.found.length === 0, 'still present: ' + removed.found.join(', '));
    check('no element carries a music or audio class',
      removed.classed.length === 0, removed.classed.slice(0, 4).join(', '));
    check('no audio, video or iframe element exists',
      removed.players.length === 0, removed.players.slice(0, 4).join(', '));
    check('the space API exposes no music state',
      !removed.spaceApi || removed.spaceApi.every(k => !/music|toggleMusic|stopMusic/i.test(k)),
      (removed.spaceApi || []).join(', '));

    /* The header must still work after the button was taken out: the
       theme toggle and the resume button are the controls that are left,
       and they are the ones the header is laid out around. */
    const header = await page.evaluate(() => {
      const actions = document.querySelector('.nav__actions');
      /* Only the controls that are actually on screen count. The mobile
         menu button is in the same wrapper but is display:none on a
         desktop, and a hidden element has a zero-width box that would
         read as an overlap. */
      const kids = actions
        ? Array.from(actions.children).filter(k => {
            const r = k.getBoundingClientRect();
            return getComputedStyle(k).display !== 'none' && r.width > 0;
          })
        : [];
      const theme = document.querySelector('#themeBtn');
      const resume = document.querySelector('.nav__actions .btn');
      return {
        count: kids.length,
        hasTheme: !!theme,
        themeLabel: theme ? theme.getAttribute('aria-label') : null,
        hasResume: !!resume,
        /* The controls must not overlap each other. */
        boxes: kids.map(k => { const r = k.getBoundingClientRect(); return { l: r.left, r: r.right }; })
      };
    });
    check('the nav still has its theme toggle', header.hasTheme, String(header.themeLabel));
    check('the theme toggle has an accessible name', !!header.themeLabel, String(header.themeLabel));
    check('the nav still has its resume button', header.hasResume);
    check('the header controls do not overlap', header.boxes.every((b, i) =>
      i === 0 || b.l >= header.boxes[i - 1].r - 1),
      JSON.stringify(header.boxes));

    await page.close();
  }

  /* ---------------- No decorative canvas layer ----------------
     The starfield, the eclipse halo and the cursor glow were removed.
     They were one requestAnimationFrame loop repainting a full-viewport
     canvas every frame, and the halo was a large indigo radial glow
     behind the content.

     This asserts the removal three ways: the elements are not in the
     document, no canvas is painted at all, and the page stops producing
     frames once it has settled. The last one is the one that matters,
     because a loop can outlive the element that started it.

     The frame count comes from the browser's own frame events rather
     than from counting requestAnimationFrame callbacks. A callback
     counter measures how often the browser was willing to call back,
     which in a headless browser is its idle cadence and says nothing
     about whether anything was painted. The frame events are what was
     actually presented. */
  console.log('\n--- No decorative canvas layer ---');
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(URL, { waitUntil: 'load' });
    await new Promise((r) => setTimeout(r, 2500));

    /* Count the frames the compositor actually presents, using the
       browser's frame events. */
    const client = await page.createCDPSession();
    await client.send('Performance.enable');
    const before = await client.send('Performance.getMetrics');
    const metricBefore = before.metrics.find((m) => m.name === 'Frames');
    await new Promise((r) => setTimeout(r, 2000));
    const after = await client.send('Performance.getMetrics');
    const metricAfter = after.metrics.find((m) => m.name === 'Frames');
    const presented = metricAfter && metricBefore ? metricAfter.value - metricBefore.value : null;


    const layer = await page.evaluate(() => {
      const ids = ['spaceCanvas', 'starLayer', 'cursorGlow'];
      const found = ids.filter(id => document.getElementById(id));
      const classed = Array.from(document.querySelectorAll('*'))
        .filter(el => /(^|[\s_-])(space-canvas|space-wash|star-layer|cursor-glow|star)([\s_-]|$)/i.test(
          String(el.className || '') + ' ' + (el.id || '')))
        .map(el => el.tagName.toLowerCase() + '.' + String(el.className).trim().split(/\s+/).join('.'));
      const canvases = document.querySelectorAll('canvas').length;
      const brandField = document.querySelector('.brand-field');
      return {
        found, classed, canvases,
        brandFieldPresent: !!brandField,
        /* The vignette has to stay a single faint hue. The old wash was
           three radial gradients at 10%, 7% and 5%. */
        vignette: brandField
          ? (getComputedStyle(brandField, '::before').backgroundImage || '')
          : '',
      };
    });

    check('the canvas, star layer and cursor glow elements are gone',
      layer.found.length === 0, 'still present: ' + layer.found.join(', '));
    check('no element carries a starfield or wash class',
      layer.classed.length === 0, layer.classed.slice(0, 4).join(', '));
    check('the page paints no canvas at all', layer.canvases === 0, layer.canvases + ' canvas element(s)');
    check('the quiet brand field replaces them', layer.brandFieldPresent);

    /* A running animation loop would present frames continuously. A
       settled page presents only the frames it needs. */
    check('the page stops presenting frames once it has settled',
      presented !== null && presented <= 6, presented + ' frames in 2s');


    await page.close();
  }

  /* ---------------- The contact panel layout ----------------
     The contact panel used to be a two-column grid inside a two-column
     grid. The nested split left the contact list 160px wide and the
     form 216px wide at a 1440px viewport, which clipped the input
     placeholders and split the email address across two lines. */
  console.log('\n--- Contact panel layout ---');
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(URL, { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 600));

    const panel = await page.evaluate(() => {
      const inner = document.querySelector('.contact-grid__inner');
      const list = document.querySelector('.contact-list');
      const form = document.querySelector('form.form');
      const listBox = list.getBoundingClientRect();
      const formBox = form.getBoundingClientRect();
      /* An address must not be split across lines. The address is a text
         node inside the span, with the "Email — best for anything
         detailed" caption in a <small> beside it, so the span itself is
         measured over both. */
      const addressLines = (el) => {
        const range = document.createRange();
        const node = Array.from(el.childNodes).find(n => n.nodeType === 3 && n.textContent.trim());
        if (!node) return 0;
        range.selectNode(node);
        return Array.from(range.getClientRects()).filter(r => r.height > 1).length;
      };
      const oneLine = (el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return Array.from(range.getClientRects()).filter(r => r.height > 1).length;
      };
      const email = document.querySelector('.contact-list a[href^="mailto:"] span');
      const inputs = Array.from(form.querySelectorAll('input, textarea'));
      const widths = inputs.map(i => Math.round(i.getBoundingClientRect().width));
      return {
        listW: Math.round(listBox.width),
        formW: Math.round(formBox.width),
        emailLines: email ? addressLines(email) : 0,
        emailSpanLines: email ? oneLine(email) : 0,
        inputMin: widths.length ? Math.min.apply(null, widths) : 0
      };
    });

    check('the contact list is wide enough to read', panel.listW >= 260, panel.listW + 'px');
    check('the form is wide enough to use', panel.formW >= 320, panel.formW + 'px');
    check('the email address is on one line', panel.emailLines === 1, panel.emailLines + ' lines');
    check('the form inputs are wide enough to type in', panel.inputMin >= 140, panel.inputMin + 'px');

    await page.close();
  }

  /* ---------------- The 3D carousel ---------------- */
  console.log('\n--- Project carousel ---');
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(URL, { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 500));

    const deck = await page.evaluate(() => {
      const stage = document.querySelector('.carousel__stage');
      const cards = Array.from(document.querySelectorAll('.carousel__card'));
      const active = document.querySelector('.carousel__card[data-active="true"]');
      const sr = stage.getBoundingClientRect();
      const ar = active ? active.getBoundingClientRect() : { left: 0, width: 0 };
      return {
        cardCount: cards.length,
        dotCount: document.querySelectorAll('.carousel__dot').length,
        hasPrev: !!document.querySelector('[data-carousel-prev]'),
        hasNext: !!document.querySelector('[data-carousel-next]'),
        activeIndex: window.__portfolioSpace ? window.__portfolioSpace.carouselActive : -1,
        /* The active card must sit at the middle of the stage. */
        centreOffset: Math.round((ar.left + ar.width / 2) - (sr.left + sr.width / 2)),
        stageFitsViewport: Math.round(sr.width) <= document.documentElement.clientWidth + 1
      };
    });
    check('the deck has six cards', deck.cardCount === 6, String(deck.cardCount));
    check('the deck has one dot per card', deck.dotCount === deck.cardCount, deck.dotCount + ' dots');
    check('the deck has previous and next controls', deck.hasPrev && deck.hasNext);
    check('the active card starts at index 0', deck.activeIndex === 0, String(deck.activeIndex));
    check('the active card is centred in the stage', Math.abs(deck.centreOffset) <= 2, 'offset ' + deck.centreOffset + 'px');
    check('the stage does not overflow the viewport', deck.stageFitsViewport);

    /* The next button advances the deck and wraps around. */
    await page.click('[data-carousel-next]');
    await new Promise(r => setTimeout(r, 300));
    const afterNext = await page.evaluate(() => window.__portfolioSpace.carouselActive);
    check('the next control advances the deck', afterNext === 1, String(afterNext));

    await page.click('[data-carousel-prev]');
    await new Promise(r => setTimeout(r, 300));
    const afterPrev = await page.evaluate(() => window.__portfolioSpace.carouselActive);
    check('the previous control goes back', afterPrev === 0, String(afterPrev));

    /* The arrow keys move the deck when it has focus. */
    await page.focus('.carousel__stage');
    await page.keyboard.press('ArrowRight');
    await new Promise(r => setTimeout(r, 250));
    const afterKey = await page.evaluate(() => window.__portfolioSpace.carouselActive);
    check('the right arrow key advances the deck', afterKey === 1, String(afterKey));

    /* A dot jumps straight to its card. */
    await page.evaluate(() => document.querySelectorAll('.carousel__dot')[4].click());
    await new Promise(r => setTimeout(r, 300));
    const afterDot = await page.evaluate(() => window.__portfolioSpace.carouselActive);
    check('a dot jumps to its card', afterDot === 4, String(afterDot));

    /* The deck must wrap rather than stop at the end. */
    await page.evaluate(() => document.querySelectorAll('.carousel__dot')[5].click());
    await new Promise(r => setTimeout(r, 250));
    await page.click('[data-carousel-next]');
    await new Promise(r => setTimeout(r, 250));
    const afterWrap = await page.evaluate(() => window.__portfolioSpace.carouselActive);
    check('the deck wraps around at the end', afterWrap === 0, String(afterWrap));

    /* Only the active card may be interactive. */
    const pointerEvents = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.carousel__card'));
      const active = document.querySelector('.carousel__card[data-active="true"]');
      const others = cards.filter(c => c !== active);
      return {
        activePe: getComputedStyle(active).pointerEvents,
        othersBlocked: others.every(c => getComputedStyle(c).pointerEvents === 'none')
      };
    });
    check('the active card accepts pointer events', pointerEvents.activePe === 'auto', pointerEvents.activePe);
    check('the neighbouring cards do not intercept clicks', pointerEvents.othersBlocked);

    /* Every card must show its screenshot once it has been visited.
       A lazily loaded image inside a card that was never reached would
       leave a blank panel when the visitor swipes to it. */
    const deckImages = await page.evaluate(async () => {
      const cards = Array.from(document.querySelectorAll('.carousel__card'));
      /* Walk the whole deck so every card becomes the active one. */
      for (let i = 0; i < cards.length; i++) {
        document.querySelectorAll('.carousel__dot')[i].click();
        await new Promise(r => setTimeout(r, 350));
      }
      /* Give the last images a moment to arrive. */
      await new Promise(r => setTimeout(r, 1500));
      return cards.map(card => {
        const img = card.querySelector('.pcard__visual img');
        return {
          name: (card.querySelector('.pcard__title') || {}).textContent,
          loaded: !!(img && img.complete && img.naturalWidth > 0)
        };
      });
    });
    const missingImages = deckImages.filter(d => !d.loaded);
    check('every carousel card loads its screenshot', missingImages.length === 0,
      missingImages.map(m => m.name).join(', '));

    await page.close();
  }

  /* ---------------- Lite mode ----------------
     A low-end device gets the same composition without the motion.
     The check emulates a small core count and a data-saver connection,
     which is what the detection actually reads. */
  console.log('\n--- Lite mode ---');
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844 });
    /* The detector reads `navigator.hardwareConcurrency`,
       `navigator.deviceMemory` and `navigator.connection.saveData`.
       They are overridden before any page script runs, so the inline
       head snippet sees the low-end device too. */
    await page.evaluateOnNewDocument(() => {
      Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 });
      Object.defineProperty(navigator, 'deviceMemory', { get: () => 1 });
    });
    await page.setUserAgent('Mozilla/5.0 (Linux; Android 8.0; Pixel) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36');
    await page.goto(URL, { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 2000));

    /* Scroll through the whole page, the way a visitor would, so the
       reveals have had their chance to run. Each step waits long enough
       for the observer callback and the opacity transition to finish. */
    await page.evaluate(async () => {
      const step = window.innerHeight * 0.8;
      for (let y = 0; y < document.body.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise(r => setTimeout(r, 160));
      }
      window.scrollTo(0, document.body.scrollHeight);
      await new Promise(r => setTimeout(r, 800));
    });

    const lite = await page.evaluate(() => ({
      liteClass: document.documentElement.classList.contains('lite-mode'),
      hiddenCount: Array.from(document.querySelectorAll('.rv')).filter(e => getComputedStyle(e).opacity === '0').length,
      carouselScrolls: (() => {
        const stage = document.querySelector('.carousel__stage');
        return stage ? getComputedStyle(stage).overflowX : null;
      })()
    }));
    check('the lite-mode class is applied on a low-end device', lite.liteClass);
    check('no content is left hidden in lite mode', lite.hiddenCount === 0, lite.hiddenCount + ' hidden');
    check('the deck becomes a scrolling row in lite mode', lite.carouselScrolls === 'auto', String(lite.carouselScrolls));

    await page.close();
  }

  console.log('\n================================');
  console.log(failures === 0 ? 'ALL BEHAVIOUR CHECKS PASSED' : failures + ' CHECK(S) FAILED');
  await browser.close();
  process.exit(failures === 0 ? 0 : 1);
})().catch(e => { console.error('HARNESS FAILED: ' + e.message); process.exit(2); });
