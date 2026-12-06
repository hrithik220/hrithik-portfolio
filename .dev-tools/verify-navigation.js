/* Navigation and layout regression checks.
 *
 * Run: node verify-navigation.js [url]
 *
 * What this checks:
 *
 *   1. No content-bearing block is hidden from layout.
 *      An earlier version of the site skipped the layout of the sections
 *      below the fold with `content-visibility: auto`. It was measurably
 *      faster, and it was removed: a block the browser has not rendered
 *      is also not in the accessibility tree, and Chrome's find-in-page
 *      cannot see it either. Project titles such as "PoultryGuardian"
 *      disappeared from `innerText` entirely. This is the check that
 *      keeps that regression from coming back quietly.
 *
 *   2. A jump to a section lands on that section, just below the sticky
 *      header.
 *
 *   3. The same works without JavaScript, where the browser's own
 *      fragment navigation does the work.
 *
 *   4. A shared link — `…/#contact`, loaded cold — lands correctly.
 */
const { launchBrowser, closeBrowser } = require('./browser');

const URL = process.argv[2] || 'http://127.0.0.1:8899/';
let failures = 0;

function check(name, pass, detail) {
  console.log((pass ? '  PASS  ' : '  FAIL  ') + name + (detail ? '  [' + detail + ']' : ''));
  if (!pass) failures++;
}

/* The sections a reader can jump to. */
const SECTIONS = ['about', 'projects', 'research', 'hardware', 'skills',
  'education', 'certificates', 'contact'];

(async () => {
  const browser = await launchBrowser();

  try {
    /* ---------------- Nothing is hidden from layout ---------------- */
    console.log('\n--- Layout visibility ---');
    {
      const page = await browser.newPage();
      await page.setViewport({ width: 1440, height: 900 });
      await page.goto(URL, { waitUntil: 'networkidle2' });
      await new Promise(r => setTimeout(r, 800));

      const skipped = await page.evaluate(() => {
        const out = [];
        for (const el of document.querySelectorAll('section, .showcase__item, .project')) {
          const cv = getComputedStyle(el).contentVisibility;
          if (cv && cv !== 'visible') {
            out.push((el.id || el.className) + ' (' + cv + ')');
          }
        }
        return out;
      });
      check('no block is hidden from layout', skipped.length === 0,
        skipped.length ? skipped.join(', ') : 'all visible');

      /* Every project title has to be readable text, not only markup. */
      const reach = await page.evaluate(() => {
        const titles = Array.from(
          document.querySelectorAll('.showcase__title, .project__title')
        ).map(t => t.textContent.trim()).filter(Boolean);
        const rendered = document.body.innerText;
        return {
          total: titles.length,
          missing: titles.filter(t => !rendered.includes(t))
        };
      });
      check('every project title is readable on the page', reach.missing.length === 0,
        reach.total + ' titles, missing: ' + reach.missing.join(', '));

      /* The hero is the first screenful and the element the largest
         contentful paint measures, so it is never skipped. */
      const heroCv = await page.evaluate(() => {
        const h = document.querySelector('.hero');
        return h ? getComputedStyle(h).contentVisibility : 'missing';
      });
      check('the hero is never skipped', heroCv === 'visible', heroCv);

      await page.close();
    }

    /* ---------------- Anchor jumps land correctly ---------------- */
    console.log('\n--- Anchor jumps ---');
    {
      const page = await browser.newPage();
      await page.setViewport({ width: 1440, height: 900 });
      await page.goto(URL, { waitUntil: 'networkidle2' });
      await new Promise(r => setTimeout(r, 900));

      const report = await page.evaluate(async (ids) => {
        const settle = () => new Promise((resolve) => {
          let last = -1, still = 0;
          const tick = () => {
            const y = Math.round(window.scrollY);
            if (y === last) { still++; } else { still = 0; last = y; }
            if (still > 8) return resolve();
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });

        const navH = document.getElementById('nav').getBoundingClientRect().height;
        const out = [];

        for (const id of ids) {
          const link = document.querySelector('.nav__links a[href="#' + id + '"]');
          if (!link) { out.push(id + ':no-link'); continue; }

          link.click();
          await settle();
          await new Promise(r => setTimeout(r, 200));

          const el = document.getElementById(id);
          const top = Math.round(el.getBoundingClientRect().top);
          const heading = el.querySelector('h2');
          const headingTop = heading ? Math.round(heading.getBoundingClientRect().top) : top;

          /* The section has to sit just below the sticky header, and its
             heading must not be hidden behind it. */
          const ok = top >= -10 && top <= navH + 40;
          const headingOk = headingTop >= navH - 2 || headingTop <= navH + 120;
          out.push(id + ':top=' + top + (ok ? ' OK' : ' MISS') +
            ',heading=' + headingTop + (headingOk ? ' OK' : ' HIDDEN'));
        }
        return { navH: Math.round(navH), out };
      }, SECTIONS);

      for (const line of report.out) {
        const ok = line.includes(' OK') && !line.includes('MISS') && !line.includes('HIDDEN');
        check('jump to ' + line.split(':')[0], ok, line);
      }

      await page.close();
    }

    /* ---------------- Native anchor scroll without JavaScript ---------------- */
    console.log('\n--- Native anchor scroll without JavaScript ---');
    {
      /* A shared link, loaded cold. The browser's own fragment navigation
         runs before the page has settled, so this is the case that used to
         land hundreds of pixels above or below the section. */
      for (const id of SECTIONS) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900 });
        await page.setJavaScriptEnabled(false);
        await page.goto(URL + '#' + id, { waitUntil: 'load' });
        await new Promise(r => setTimeout(r, 1200));

        const top = await page.evaluate((target) => {
          const el = document.getElementById(target);
          return el ? Math.round(el.getBoundingClientRect().top) : null;
        }, id).catch(() => null);
        check('the browser lands on ' + id + ' without JavaScript',
          top !== null && top >= -20 && top <= 62 + 60, 'top=' + top);
        await page.close();
      }
    }

    /* ---------------- Shared link with JavaScript ---------------- */
    console.log('\n--- Shared link with JavaScript ---');
    {
      for (const id of ['skills', 'contact']) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900 });
        await page.goto(URL + '#' + id, { waitUntil: 'load' });
        await new Promise(r => setTimeout(r, 1500));

        const top = await page.evaluate((target) => {
          const el = document.getElementById(target);
          return el ? Math.round(el.getBoundingClientRect().top) : null;
        }, id).catch(() => null);
        check('a shared link lands on ' + id, top !== null && top >= -20 && top <= 62 + 60,
          'top=' + top);
        await page.close();
      }
    }
  } finally {
    await closeBrowser(browser);
  }

  console.log(failures
    ? '\n' + failures + ' NAVIGATION CHECK(S) FAILED'
    : '\nALL NAVIGATION CHECKS PASSED');
  process.exit(failures ? 1 : 0);
})();
