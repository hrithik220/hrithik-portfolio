/* Verifies the deployed site in a headless Microsoft Edge.
 *
 * Checks, at 390x844 and 1440x900, in both themes:
 *   - the About section lost both removed paragraphs
 *   - the About heading, italic statement, thesis paragraph, four
 *     metrics and the section label are still there
 *   - the shorter project copy is live
 *   - the Projects carousel shows its cards, and the arrows and dots work
 *   - the page has no console errors and no failed requests
 *   - no asset is served from a stale cache
 *
 * Usage: node verify-live-about.js <url>
 */
const puppeteer = require('puppeteer');

const URL = process.argv[2] || 'https://hrithiksilawat.vercel.app/';
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

const REMOVED = [
  'Most of my work starts as a course requirement',
  'I build full-stack platforms such as',
];

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok, detail: detail || '' });
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  [' + detail + ']' : ''}`);
}

async function newPage(browser, width, height, theme) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument((t) => {
    try { localStorage.setItem('hrithik-theme', t); } catch (e) {}
  }, theme);

  const consoleErrors = [];
  const failedRequests = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => consoleErrors.push(String(e.message || e)));
  page.on('requestfailed', (r) =>
    failedRequests.push(`${r.failure() && r.failure().errorText} ${r.url()}`)
  );
  page.on('response', (r) => {
    if (r.status() >= 400) failedRequests.push(`${r.status()} ${r.url()}`);
  });

  await page.goto(URL, { waitUntil: 'networkidle0', timeout: 90000 });
  await new Promise((r) => setTimeout(r, 1200));
  return { page, consoleErrors, failedRequests };
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath: EDGE,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'],
  });

  try {
    for (const pair of [
      ['phone 390x844', 390, 844],
      ['desktop 1440x900', 1440, 900],
    ]) {
      const label = pair[0];
      const width = pair[1];
      const height = pair[2];
      for (const theme of ['dark', 'light']) {
        console.log(`\n=== ${label} / ${theme} ===`);
        const opened = await newPage(browser, width, height, theme);
        const page = opened.page;
        const consoleErrors = opened.consoleErrors;
        const failedRequests = opened.failedRequests;

        /* Scroll the page so every observer fires and the carousel
         * reveals its cards. */
        await page.evaluate(async () => {
          const step = Math.round(window.innerHeight * 0.6);
          for (let y = 0; y < document.body.scrollHeight; y += step) {
            window.scrollTo(0, y);
            await new Promise((r) => requestAnimationFrame(r));
          }
          window.scrollTo(0, 0);
          await new Promise((r) => setTimeout(r, 700));
        });

        /* --- About --- */
        const about = await page.evaluate((removed) => {
          const sec = document.getElementById('about');
          if (!sec) return null;
          const text = sec.textContent.replace(/\s+/g, ' ');
          const statement = sec.querySelector('.about__statement');
          const title = sec.querySelector('.section-head__title');
          const firstP = sec.querySelector('.prose p');
          const r = (el) => (el ? el.getBoundingClientRect() : null);
          const st = r(statement);
          const fp = r(firstP);
          const ti = r(title);
          const eyebrowEl = sec.querySelector('.eyebrow');
          return {
            eyebrow: eyebrowEl ? eyebrowEl.textContent.trim() : '',
            title: title ? title.textContent.trim() : '',
            statement: statement
              ? statement.textContent.replace(/\s+/g, ' ').replace(/\s+\./g, '.').trim()
              : '',
            thesis: firstP ? firstP.textContent.replace(/\s+/g, ' ').trim() : '',
            metrics: sec.querySelectorAll('.metrics .count').length,
            hasNote: !!sec.querySelector('.section-head__note'),
            removedStillThere: removed.filter((r) => text.includes(r)),
            gapTitleStatement: st && ti ? Math.round(st.top - ti.bottom) : -1,
            gapStatementPara: st && fp ? Math.round(fp.top - st.bottom) : -1,
          };
        }, REMOVED);

        check('the about section exists', !!about);
        if (about) {
          check('both removed paragraphs are gone', about.removedStillThere.length === 0,
            about.removedStillThere.join(' | '));
          check('the section label stays', about.eyebrow === '01 — About', about.eyebrow);
          check('the large heading stays',
            about.title === 'An engineer who prefers working systems to working demos.');
          check('the italic statement stays',
            about.statement ===
              'My strongest work sits at the seam between software architecture and the domain it serves.',
            about.statement.slice(0, 40));
          check('the thesis paragraph stays',
            about.thesis.includes('sequence-aware deep learning model for cardiac MRI') &&
              about.thesis.includes('Arduino firmware for a sorting bin and a poultry-monitoring system'));
          check('the four metrics stay', about.metrics === 4, String(about.metrics));
          check('the removed side note is gone', about.hasNote === false);
          check('heading and statement are not jammed',
            about.gapTitleStatement >= 16 && about.gapTitleStatement <= 80,
            about.gapTitleStatement + 'px');
          check('statement and paragraph are evenly spaced',
            about.gapStatementPara >= 12 && about.gapStatementPara <= 40,
            about.gapStatementPara + 'px');
        }

        /* --- Carousel --- */
        const carousel = await page.evaluate(() => {
          const cards = Array.from(document.querySelectorAll('#projectCarousel .carousel__card'));
          const dots = Array.from(document.querySelectorAll('#projectCarousel .carousel__dot'));
          const prev = document.querySelector('#projectCarousel [aria-label*="Previous"]');
          const next = document.querySelector('#projectCarousel [aria-label*="Next"]');
          const visible = cards.filter((c) => {
            const r = c.getBoundingClientRect();
            const cs = getComputedStyle(c);
            return (
              cs.display !== 'none' &&
              cs.visibility !== 'hidden' &&
              parseFloat(cs.opacity) > 0.05 &&
              r.width > 20 &&
              r.height > 20
            );
          });
          const box = (el) => {
            const r = el.getBoundingClientRect();
            return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top) };
          };
          return {
            cardCount: cards.length,
            visibleCards: visible.length,
            visibleBoxes: visible.map(box),
            dotCount: dots.length,
            dotsOnOneRow: (() => {
              if (!dots.length) return true;
              const tops = new Set(dots.map((d) => Math.round(d.getBoundingClientRect().top)));
              return tops.size === 1;
            })(),
            hasPrev: !!prev,
            hasNext: !!next,
            firstDotSelected: dots.length
              ? dots[0].getAttribute('aria-current') === 'true'
              : false,
            hscroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          };
        });

        check('the carousel has its six cards', carousel.cardCount === 6, String(carousel.cardCount));
        check('carousel cards are visible', carousel.visibleCards >= 1, String(carousel.visibleCards));
        check('no horizontal scroll', carousel.hscroll <= 0, carousel.hscroll + 'px');
        check('the six dots fit on one row', carousel.dotsOnOneRow, String(carousel.dotCount) + ' dots');
        check('the previous and next arrows exist', carousel.hasPrev && carousel.hasNext);
        check('the first dot starts selected', carousel.firstDotSelected);

        /* On a phone the cards must not be squashed: a visible card
         * should be most of the viewport wide. */
        if (width <= 430 && carousel.visibleBoxes.length) {
          const w = carousel.visibleBoxes[0].w;
          check('a phone card keeps a usable width', w >= Math.min(280, width * 0.7),
            w + 'px of ' + width);
        }

        /* --- Arrows and dots work --- */
        const selected = () =>
          page.evaluate(() => {
            const dots = Array.from(
              document.querySelectorAll('#projectCarousel .carousel__dot')
            );
            const i = dots.findIndex(
              (d) => d.getAttribute('aria-current') === 'true'
            );
            const active = document.querySelector('#projectCarousel .carousel__card[data-active="true"]');
            return (i >= 0 ? 'dot' + i : 'no-dot') + ' card=' +
              (active ? active.getAttribute('data-project') : 'none');
          });

        const before = await selected();
        await page.evaluate(() => {
          const next = document.querySelector('#projectCarousel [aria-label*="Next"]');
          if (next) next.click();
        });
        await new Promise((r) => setTimeout(r, 900));
        const afterArrow = await selected();
        check('the next arrow advances the carousel', afterArrow !== before,
          before + ' -> ' + afterArrow);

        await page.evaluate(() => {
          const dots = document.querySelectorAll('#projectCarousel .carousel__dot');
          if (dots[3]) dots[3].click();
        });
        await new Promise((r) => setTimeout(r, 900));
        const afterDot = await selected();
        check('a dot selects a project', afterDot !== afterArrow,
          afterArrow + ' -> ' + afterDot);

        /* --- Shorter project copy is live --- */
        const copy = await page.evaluate(() => {
          const card = document.querySelector('#projectCarousel .carousel__card .pcard__text');
          const entry = document.querySelector('#showcase-hridayu .showcase__problem');
          const wordCount = (el) =>
            el ? el.textContent.trim().split(/\s+/).filter(Boolean).length : -1;
          return {
            cardWords: wordCount(card),
            entryWords: wordCount(entry),
            entryText: entry ? entry.textContent.replace(/\s+/g, ' ').trim() : '',
          };
        });
        check('the carousel card copy is short', copy.cardWords >= 5 && copy.cardWords <= 22,
          copy.cardWords + ' words');
        check('the project entry copy is short', copy.entryWords >= 5 && copy.entryWords <= 22,
          copy.entryWords + ' words');
        check('the entry copy is the shortened wording',
          copy.entryText.indexOf('AI-assisted cardiac screening and referral platform for Bangladesh') === 0,
          copy.entryText.slice(0, 60));

        /* --- Console and network --- */
        check('no console errors', consoleErrors.length === 0,
          consoleErrors.slice(0, 3).join(' | '));
        check('no failed requests', failedRequests.length === 0,
          failedRequests.slice(0, 3).join(' | '));

        /* --- Cache headers --- */
        const cache = await page.evaluate(async () => {
          const read = async (u) => {
            const r = await fetch(u, { method: 'HEAD', cache: 'no-store' });
            return r.headers.get('cache-control') || '';
          };
          return {
            css: await read('assets/css/main.css'),
            js: await read('assets/js/main.js'),
          };
        });
        check('the stylesheet is not served from a stale cache',
          /max-age=0|no-cache|must-revalidate/i.test(cache.css), cache.css);
        check('the script is not served from a stale cache',
          /max-age=0|no-cache|must-revalidate/i.test(cache.js), cache.js);

        await page.close();
      }
    }
  } finally {
    await browser.close();
  }

  const failed = results.filter((r) => !r.ok);
  console.log('');
  console.log('========================================');
  console.log(results.length - failed.length + '/' + results.length + ' live checks passed');
  if (failed.length) {
    console.log('');
    console.log('FAILED:');
    for (const f of failed) console.log('  ' + f.name + '  ' + f.detail);
  }
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
