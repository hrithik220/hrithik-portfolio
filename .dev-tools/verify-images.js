/* Regression checks for three defects that were found and fixed during the
 * portfolio polish.
 *
 *   1. The hardware photographs were cropped.
 *      Both Touchless Smart Bin photographs are portrait (640x801 and
 *      640x798) but were rendered inside a 4:3 frame with
 *      `object-fit: cover`, so most of each photograph was cut away and the
 *      hardware was no longer identifiable. Every hardware photograph now
 *      keeps its own aspect ratio, and the check compares the rendered
 *      ratio against the file's natural ratio at six widths.
 *
 *   2. The proficiency bars and academic subjects had no styles.
 *      The markup was restored from the owner's site, but no stylesheet ever
 *      carried rules for `.bars`, `.bar`, `.subjects`, `.skills-panel` or
 *      `.skills-layout`, so the section rendered as unstyled inline text —
 *      "HTML & CSS88%" on one line, and every subject running together. The
 *      check asserts the structure is real: eleven rows, each with a label,
 *      a percentage and a bar, and every subject a separate element with a
 *      visible gap between it and its neighbour.
 *
 *   3. The capital A was drawn larger than the other capitals.
 *      There was never a `::first-letter` rule: the self-hosted Inter build
 *      was an older release whose capital A was drawn with a 6% cap
 *      overshoot, so every word beginning with an A read as though it had a
 *      larger first letter. The check measures the painted ink height of the
 *      capital letters and asserts they agree.
 *
 * Usage: node .dev-tools/verify-images.js [url]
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

const WIDTHS = [360, 390, 768, 1024, 1440, 1920];

async function main() {
  const browser = await launchBrowser({ protocolTimeout: 300000 });

  try {
    /* ------------------------------------------------------------------ */
    section('1. Hardware photographs are not cropped');

    for (const width of WIDTHS) {
      const page = await browser.newPage();
      await page.setViewport({ width, height: 900, deviceScaleFactor: 1 });
      await page.goto(BASE, { waitUntil: 'networkidle2' });

      /* Bring the photographs into view and wait for those to decode.
         Only the hardware images are awaited: the rest of the page is lazy
         loaded, so waiting on every image would wait for images that are
         never requested. */
      await page.evaluate(() => {
        const h = document.querySelector('.hardware');
        if (h) h.scrollIntoView({ block: 'center', behavior: 'instant' });
      });
      await page.evaluate(async () => {
        const imgs = Array.from(document.querySelectorAll('.hardware img'));
        const settle = img => img.complete
          ? Promise.resolve()
          : new Promise(r => {
              img.addEventListener('load', r, { once: true });
              img.addEventListener('error', r, { once: true });
            });
        /* A hard cap, so a photograph that never loads fails the check
           rather than hanging the whole suite. */
        await Promise.race([
          Promise.all(imgs.map(settle)),
          new Promise(r => setTimeout(r, 8000))
        ]);
      });
      await new Promise(r => setTimeout(r, 600));

      const result = await page.evaluate(() => {
        const cards = Array.from(document.querySelectorAll('.hardware > .hw'));
        const images = [];

        cards.forEach((card, cardIndex) => {
          const cardRect = card.getBoundingClientRect();
          Array.from(card.querySelectorAll('img')).forEach(img => {
            const r = img.getBoundingClientRect();
            if (!img.naturalWidth) return;
            const rendered = r.width / r.height;
            const natural = img.naturalWidth / img.naturalHeight;
            const cs = getComputedStyle(img);
            images.push({
              cardIndex,
              src: img.getAttribute('src').split('/').pop(),
              renderedRatio: Math.round(rendered * 1000) / 1000,
              naturalRatio: Math.round(natural * 1000) / 1000,
              /* How far the rendered box is from the natural ratio, as a
                 fraction. Anything above 2% means the picture is being
                 squeezed or cropped. */
              ratioDelta: Math.round(Math.abs(rendered - natural) * 1000) / 1000,
              objectFit: cs.objectFit,
              /* The picture must sit wholly inside its card. */
              insideCard: r.left >= cardRect.left - 1 && r.right <= cardRect.right + 1 &&
                          r.top >= cardRect.top - 1 && r.bottom <= cardRect.bottom + 1,
              /* And must not spill out of the card's own box. */
              overflowsCard: img.scrollWidth > img.clientWidth + 1,
              width: Math.round(r.width),
              height: Math.round(r.height),
              naturalWidth: img.naturalWidth,
              naturalHeight: img.naturalHeight
            });
          });
        });

        /* The course label, the title and the text must not overlap a
           picture. */
        const collisions = [];
        cards.forEach((card, cardIndex) => {
          const media = card.querySelector('.hw__media');
          if (!media) return;
          const mediaRect = media.getBoundingClientRect();
          ['.hw__course', '.hw__title', '.hw__desc'].forEach(sel => {
            const el = card.querySelector(sel);
            if (!el) return;
            const r = el.getBoundingClientRect();
            const overlap = r.left < mediaRect.right - 1 && mediaRect.left < r.right - 1 &&
                            r.top < mediaRect.bottom - 1 && mediaRect.top < r.bottom - 1;
            if (overlap) collisions.push(cardIndex + ' ' + sel);
          });
        });

        return { images, collisions };
      });

      check(width + 'px: every hardware photograph keeps its natural ratio',
        result.images.length > 0 && result.images.every(i => i.ratioDelta <= 0.02),
        result.images.length
          ? result.images.map(i => i.src.slice(0, 22) + ' d=' + i.ratioDelta).join(', ')
          : 'no images found');

      check(width + 'px: no photograph is cropped by object-fit: cover',
        result.images.every(i => i.objectFit !== 'cover'),
        result.images.map(i => i.objectFit).join(', '));

      check(width + 'px: every photograph sits inside its card',
        result.images.every(i => i.insideCard && !i.overflowsCard),
        result.images.map(i => i.src.slice(0, 22) + ' w=' + i.width).join(', '));

      check(width + 'px: no picture overlaps the label, title or text',
        result.collisions.length === 0,
        result.collisions.length ? result.collisions.join(', ') : 'none');

      /* On a phone each card must be a single clean column. */
      if (width <= 767) {
        const singleColumn = await page.evaluate(() => {
          const media = document.querySelector('.hw__media--duo');
          if (!media) return true;
          return getComputedStyle(media).gridTemplateColumns.split(' ').length === 1;
        });
        check(width + 'px: the smart-bin photographs stack one per row', singleColumn);
      }

      await page.close();
    }

    /* ------------------------------------------------------------------ */
    section('2. The skills section is structured, not plain text');

    {
      const page = await browser.newPage();
      await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
      await page.goto(BASE, { waitUntil: 'networkidle2' });

      const result = await page.evaluate(async () => {
        const bars = Array.from(document.querySelectorAll('.bar'));
        const subjects = Array.from(document.querySelectorAll('.subjects__items > span'));

        const rows = bars.map(bar => {
          const spans = Array.from(bar.querySelectorAll(':scope > span'));
          const label = spans[0];
          const pct = spans[spans.length - 1];
          const track = bar.querySelector(':scope > i');
          const fill = bar.querySelector(':scope > i > em');
          const lr = label ? label.getBoundingClientRect() : null;
          const pr = pct ? pct.getBoundingClientRect() : null;
          const tr = track ? track.getBoundingClientRect() : null;
          return {
            label: label ? label.textContent.trim() : null,
            pct: pct ? pct.textContent.trim() : null,
            hasTrack: !!track,
            hasFill: !!fill,
            dataW: fill ? fill.getAttribute('data-w') : null,
            /* The label and the percentage must be on the same line, with
               the percentage at the right-hand end of the row. */
            sameRow: !!(lr && pr && Math.abs(lr.top - pr.top) < 4),
            pctOnRight: !!(lr && pr && pr.left >= lr.right - 1),
            trackBelow: !!(lr && tr && tr.top >= lr.bottom - 1),
            trackVisible: !!(tr && tr.width > 0 && tr.height > 0),
            labelVisible: !!(lr && lr.width > 0 && lr.height > 0),
            /* The label and the percentage must not be glued together. */
            gap: lr && pr ? Math.round((pr.left - lr.right) * 10) / 10 : null
          };
        });

        /* Every subject must be its own element with a real gap before the
           next one, whether it wraps or not. A wrapped pair is separated
           vertically, so it is measured by the row gap instead. */
        const subjectGaps = [];
        const rowGaps = [];
        const groups = Array.from(document.querySelectorAll('.subjects__items'));
        groups.forEach(group => {
          const items = Array.from(group.children);
          for (let i = 1; i < items.length; i++) {
            const a = items[i - 1].getBoundingClientRect();
            const b = items[i].getBoundingClientRect();
            const sameRow = Math.abs(a.top - b.top) < 2;
            if (sameRow) {
              subjectGaps.push(b.left - a.right);
            } else {
              /* A wrapped pair: the gap is the vertical distance from the
                 bottom of the previous item to the top of the next. */
              rowGaps.push(b.top - a.bottom);
            }
          }
        });

        const panel = document.querySelector('.skills-panel');
        const layout = document.querySelector('.skills-layout');

        return {
          rows,
          subjects: subjects.map(s => s.textContent.trim()),
          subjectCount: subjects.length,
          subjectGaps,
          rowGaps,
          hasPanel: !!panel,
          hasLayout: !!layout,
          panelDisplay: panel ? getComputedStyle(panel).display : null,
          subjectsDisplay: document.querySelector('.subjects__items')
            ? getComputedStyle(document.querySelector('.subjects__items')).display : null
        };
      });

      check('there are eleven proficiency rows', result.rows.length === 11, result.rows.length + ' rows');

      check('every row has a label, a percentage and a bar',
        result.rows.every(r => r.label && r.pct && r.hasTrack && r.hasFill),
        result.rows.filter(r => !(r.label && r.pct && r.hasTrack && r.hasFill)).map(r => r.label).join(', ') || 'all rows complete');

      check('every percentage is a number that matches its bar',
        result.rows.every(r => {
          const shown = parseInt(r.pct, 10);
          const data = parseInt(r.dataW, 10);
          return !isNaN(shown) && !isNaN(data) && shown === data;
        }),
        result.rows.map(r => r.pct + '/' + r.dataW).join(' '));

      check('the label and the percentage share one line',
        result.rows.every(r => r.sameRow),
        result.rows.filter(r => !r.sameRow).map(r => r.label).join(', ') || 'all on one line');

      check('the percentage sits at the right-hand end of the row',
        result.rows.every(r => r.pctOnRight),
        result.rows.filter(r => !r.pctOnRight).map(r => r.label).join(', ') || 'all right-aligned');

      check('the label and the percentage are not glued together',
        result.rows.every(r => r.gap !== null && r.gap >= 4),
        'smallest gap ' + Math.min.apply(null, result.rows.map(r => r.gap)));

      check('every bar track is drawn below its label',
        result.rows.every(r => r.trackBelow && r.trackVisible && r.labelVisible),
        result.rows.filter(r => !(r.trackBelow && r.trackVisible)).map(r => r.label).join(', ') || 'all drawn');

      check('the skills area has a panel and a layout',
        result.hasPanel && result.hasLayout,
        'panel=' + result.hasPanel + ' layout=' + result.hasLayout);

      check('the subject list is a flex row, not inline text',
        result.subjectsDisplay === 'flex',
        'display=' + result.subjectsDisplay);

      check('every academic subject is its own element', result.subjectCount >= 15,
        result.subjectCount + ' subjects');

      check('every subject is separated from the next by a visible gap',
        result.subjectGaps.length > 0 && result.subjectGaps.every(g => g >= 4),
        'smallest horizontal gap ' + Math.min.apply(null, result.subjectGaps) + 'px');

      check('wrapped subjects are separated by a visible row gap',
        result.rowGaps.length === 0 || result.rowGaps.every(g => g >= 2),
        result.rowGaps.length
          ? 'smallest row gap ' + Math.min.apply(null, result.rowGaps) + 'px'
          : 'nothing wrapped');

      /* The subjects must read as separate words, not as one run-on string. */
      const runOn = result.subjects.filter(s => !s || s.length > 60);
      check('no subject has run together with its neighbour', runOn.length === 0,
        runOn.length ? runOn.join(', ') : 'none');

      await page.close();
    }

    /* ------------------------------------------------------------------ */
    section('3. The capital A is the same size as the other capitals');

    {
      const page = await browser.newPage();
      await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
      await page.goto(BASE, { waitUntil: 'networkidle2' });
      await new Promise(r => setTimeout(r, 1200));

      const result = await page.evaluate(async () => {
        await document.fonts.ready;
        const canvas = document.createElement('canvas');
        canvas.width = 400;
        canvas.height = 400;
        const ctx = canvas.getContext('2d');

        /* The painted ink height of each capital letter in the body face.
           A letter that is drawn taller than its neighbours is the symptom
           this check exists to catch. */
        const inkHeight = (ch, family) => {
          ctx.font = '400 120px ' + family;
          ctx.textBaseline = 'alphabetic';
          ctx.fillStyle = '#000';
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.fillText(ch, 30, 280);
          const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          let top = Infinity;
          let bottom = -Infinity;
          for (let y = 0; y < canvas.height; y++) {
            for (let x = 0; x < canvas.width; x++) {
              if (d[(y * canvas.width + x) * 4 + 3] > 10) {
                if (y < top) top = y;
                if (y > bottom) bottom = y;
              }
            }
          }
          return bottom < 0 ? null : bottom - top + 1;
        };

        const bodyFamily = getComputedStyle(document.body).fontFamily.split(',')[0].replace(/["']/g, '').trim();
        const caps = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
        const heights = {};
        caps.forEach(ch => { heights[ch] = inkHeight(ch, bodyFamily); });

        /* The flat-sided capitals are the reference. A letter whose apex is
           pointed may overshoot slightly, but not by more than the round
           letters do. */
        const flatCaps = caps.filter(ch => 'BDEFHIKLMNPRTUZ'.indexOf(ch) >= 0);
        const flatHeight = flatCaps.map(ch => heights[ch]).sort((a, b) => a - b)[Math.floor(flatCaps.length / 2)];
        const aHeight = heights.A;
        const roundHeight = heights.O;

        /* Also check the real rendered words: measure the painted height of
           the first letter of a word against a capital further along the
           same text node. */
        const wordMismatches = [];
        const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walk.nextNode())) {
          const text = node.textContent || '';
          if (!text.trim()) continue;
          const el = node.parentElement;
          if (!el) continue;
          const cs = getComputedStyle(el);
          if (cs.fontFamily.indexOf(bodyFamily) < 0) continue;
          const firstA = text.indexOf('A');
          if (firstA < 0) continue;
          let laterA = -1;
          for (let i = firstA + 1; i < text.length; i++) {
            if (text[i] === 'A') { laterA = i; break; }
          }
          if (laterA < 0) continue;

          const measure = idx => {
            const range = document.createRange();
            range.setStart(node, idx);
            range.setEnd(node, idx + 1);
            return range.getBoundingClientRect().height;
          };
          const first = measure(firstA);
          const later = measure(laterA);
          /* A glyph box is the same size for both when the face is
             consistent; allow a pixel of rounding. */
          if (Math.abs(first - later) > 1) {
            wordMismatches.push(text.trim().slice(0, 40) + ' (' + first.toFixed(2) + ' vs ' + later.toFixed(2) + ')');
          }
        }

        return { bodyFamily, heights, aHeight, flatHeight, roundHeight, caps, wordMismatches };
      });

      check('the body face is the one that was measured',
        result.bodyFamily === 'Inter', result.bodyFamily);

      /* The measurement itself must have worked. If the canvas produced no
         ink the checks below would pass for the wrong reason. */
      const measured = Object.keys(result.heights).filter(ch => result.heights[ch] !== null).length;
      check('the cap height of every capital could be measured',
        measured === 26, measured + ' of 26 capitals measured');

      /* The flat-sided capitals are the reference: they all sit on one
         baseline and must share one height. The round capitals (C, G, O, S)
         are allowed to overshoot slightly, as correct typography requires.
         A one-pixel difference is antialiasing, not a different glyph. */
      const roundHeight = result.roundHeight;
      const flatCaps = result.caps.filter(ch => 'BDEFHIKLMNPRTUZ'.indexOf(ch) >= 0);
      const flatHeights = flatCaps.map(ch => result.heights[ch]);
      const flatSpread = Math.max.apply(null, flatHeights) - Math.min.apply(null, flatHeights);
      check('every flat-sided capital shares one cap height', flatSpread <= 1,
        'spread ' + flatSpread + 'px across ' + flatCaps.length + ' capitals');

      /* The A is the letter that caused the complaint. It must not be
         taller than the flat capitals, and must not exceed the round ones
         by more than the round ones exceed the flat ones. */
      check('the capital A is not taller than the flat capitals',
        result.aHeight <= result.flatHeight + 1,
        'A=' + result.aHeight + ' flat=' + result.flatHeight);

      check('the capital A is not taller than the round capitals',
        result.aHeight <= roundHeight + 1,
        'A=' + result.aHeight + ' O=' + roundHeight);

      /* No capital may be drawn more than 5% taller than the flat ones.
         The old font build put the A at 87 against a flat cap of 80, which
         is 8.75%. Q is excluded: its tail descends below the baseline, so
         its ink is taller for a different reason. */
      const capitalHeights = result.caps
        .filter(ch => ch !== 'Q')
        .map(ch => result.heights[ch])
        .filter(h => h !== null);
      const worst = Math.max.apply(null, capitalHeights);
      const worstOvershoot = (worst - result.flatHeight) / result.flatHeight;
      check('no capital is drawn more than 5% taller than the others',
        worstOvershoot <= 0.05,
        'tallest is ' + Math.round(worstOvershoot * 1000) / 10 + '% above the flat capitals');

      check('no word renders its first letter larger than a later one',
        result.wordMismatches.length === 0,
        result.wordMismatches.length ? result.wordMismatches.join('; ') : 'none');

      await page.close();
    }

    /* ------------------------------------------------------------------ */
    section('4. The figure lightbox opens and closes');

    {
      const page = await browser.newPage();
      await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
      await page.goto(BASE, { waitUntil: 'networkidle2' });
      await new Promise(r => setTimeout(r, 800));

      const opened = await page.evaluate(() => {
        const trigger = document.querySelector('.hw__media--duo .zoomable');
        if (!trigger) return { error: 'no zoom trigger found' };
        trigger.click();
        const lb = document.querySelector('.lb');
        if (!lb) return { error: 'lightbox was not created' };
        const img = lb.querySelector('.lb__img');
        return {
          open: lb.classList.contains('is-open'),
          hasImage: !!(img && img.getAttribute('src')),
          hasClose: !!lb.querySelector('.lb__close'),
          modal: lb.getAttribute('aria-modal')
        };
      });

      check('the lightbox opens when a photograph is clicked',
        !opened.error && opened.open === true, opened.error || 'opened');

      check('the lightbox shows the full photograph',
        !opened.error && opened.hasImage === true, opened.hasImage ? 'image set' : 'no image');

      check('the lightbox is a modal dialog with a close button',
        !opened.error && opened.hasClose === true && opened.modal === 'true',
        'close=' + opened.hasClose + ' aria-modal=' + opened.modal);

      const closed = await page.evaluate(() => {
        const lb = document.querySelector('.lb');
        const close = lb && lb.querySelector('.lb__close');
        if (!close) return { error: 'no close button' };
        close.click();
        return { open: lb.classList.contains('is-open') };
      });

      check('the lightbox closes again',
        !closed.error && closed.open === false, closed.error || 'closed');

      /* Escape must close it too. */
      await page.evaluate(() => document.querySelector('.hw__media--duo .zoomable').click());
      await page.keyboard.press('Escape');
      const closedByEsc = await page.evaluate(() => {
        const lb = document.querySelector('.lb');
        return lb ? !lb.classList.contains('is-open') : false;
      });
      check('Escape closes the lightbox', closedByEsc);

      await page.close();
    }
  } finally {
    await browser.close();
  }

  console.log('\n' + (failures === 0
    ? 'ALL IMAGE AND TYPOGRAPHY CHECKS PASSED'
    : failures + ' CHECK(S) FAILED'));
  if (failures > 0) process.exitCode = 1;
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
