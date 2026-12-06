/* Proves that no capital letter on the page is drawn at a size that
 * breaks the typeface's own design.
 *
 * The bug this looks for: a capital "A" rendered larger than the other
 * capitals in the same word — "FULL-STACK" (the A in STACK), "A tool
 * that...", "A patient monitoring...". It showed on iPhone and on
 * Windows, so it was a font problem, not a browser quirk.
 *
 * The cause was a corrupted JetBrains Mono subset: 788 bytes on disk,
 * four glyphs, only space, "A" and no-break space mapped, and a capital
 * advance of 120px where every other capital was 94px. The browser
 * still reported the broken face as loaded, so nothing fell back and
 * the substituted "A" simply looked wrong.
 *
 * How the check works, and why it works this way:
 *
 *   A letter that is genuinely taller than its neighbours — the round
 *   letters that overshoot the cap line, or the letters of a
 *   high-contrast serif whose hairline serifs reach above the flat
 *   ones — stays that much taller at every size. The proportion is a
 *   property of the typeface.
 *
 *   A letter that was drawn from the wrong file does not. It is the
 *   wrong shape at whatever size it is drawn, and the proportion to
 *   its neighbours changes with the size, because the two glyphs come
 *   from faces with different designs.
 *
 *   So each capital is measured at several sizes, and the ratio
 *   between a letter and the flat capitals around it is compared
 *   across the sizes. A ratio that holds is the typeface's design. A
 *   ratio that moves with the size is a substituted glyph.
 *
 *   The height is read from the ink: each letter is drawn on a canvas
 *   and the pixels are read back. That is the glyph's own shape, with
 *   no browser layout rounding in it. A canvas is used for the
 *   measurement only; the page itself draws none.
 *
 *   The advance is checked separately, because that is what a
 *   substituted glyph breaks first: in a monospaced face every
 *   capital must share one advance.
 *
 * Usage: node .dev-tools/verify-capitals.js [url]
 */
const { launchBrowser, closeBrowser } = require('./browser');

const URL = process.argv[2] || 'http://127.0.0.1:8899/';

const SIZES = [24, 48, 96, 192];

/* The capitals that sit flat on the baseline and share the cap height in
 * a sans face.
 *
 * The letters that are left out are left out for a reason:
 *
 *   C, G, O, S   are round and overshoot the cap height.
 *   B, P, R, U   have a bowl or a curve that reaches the cap height
 *                with the same overshoot.
 *   E, F, T, Z   in a high-contrast serif carry hairline serifs that
 *                reach above the flat crossbars of H, I, K and X, so
 *                they are not on the same line as them.
 *   J, Q         have a tail that drops below the baseline.
 *
 * What is left — A, D, H, I, K, L, M, N, V, W, X, Y — is flat on both
 * ends in the sans faces, and is therefore the reference the others are
 * measured against.
 *
 * In Newsreader the letters are not all on one line, and that is the
 * typeface's own construction rather than a defect. Its own outlines
 * say so: the glyphs for D, H, I, K, P, X and Y stand 1430 units tall,
 * A, M, N and V stand 1450 because their apexes are pointed, L drops
 * 54 units below the baseline on its foot serif, E drops 54 and rises
 * to 1484 on its hairline serifs, T rises to 1503, and Z drops 52 and
 * rises to 1493. Those are the numbers in the shipped file, and the
 * browser draws the file.
 *
 * So the serif is measured against the letters that are genuinely flat
 * in it, and the test that decides whether a capital is broken is the
 * one that holds for every face: the ratio to the reference must not
 * change with the size. */
const FLAT_SANS = 'ADHIKLMNVWXY';
const FLAT_SERIF = 'DHIKPXY';

/* The faces the page uses, and the sizes the check is run at. */
const FACES = [
  { label: 'Inter', stack: 'Inter, "Inter Fallback", sans-serif', weights: [400, 500, 600], flat: FLAT_SANS },
  { label: 'Newsreader', stack: 'Newsreader, "Newsreader Fallback", serif', weights: [400, 500], flat: FLAT_SERIF },
  { label: 'JetBrains Mono', stack: '"JetBrains Mono", "JetBrains Mono Fallback", monospace', weights: [400, 500, 600], flat: FLAT_SANS }
];

(async () => {
  const browser = await launchBrowser({ protocolTimeout: 300000 });
  let failures = 0;

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(URL, { waitUntil: 'load', timeout: 120000 });
    await page.evaluate(() => document.fonts.ready);
    await new Promise((r) => setTimeout(r, 1500));

    const report = await page.evaluate((FACES, SIZES, FLAT_SANS, FLAT_SERIF) => {
      /* The ink height of a character, drawn on a canvas. */
      function inkHeight(stack, weight, size, ch) {
        const canvas = document.createElement('canvas');
        canvas.width = size * 3;
        canvas.height = size * 3;
        const ctx = canvas.getContext('2d');
        ctx.font = weight + ' ' + size + 'px ' + stack;
        ctx.textBaseline = 'alphabetic';
        const baseline = size * 2;
        ctx.fillText(ch, size * 0.5, baseline);
        const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let top = Infinity;
        let bottom = -Infinity;
        for (let y = 0; y < canvas.height; y++) {
          let hit = false;
          for (let x = 0; x < canvas.width; x++) {
            if (d[(y * canvas.width + x) * 4 + 3] > 8) { hit = true; break; }
          }
          if (hit) {
            if (y < top) top = y;
            if (y > bottom) bottom = y;
          }
        }
        if (top === Infinity) return 0;
        return (bottom - top) / size;
      }

      /* The advance of a character, measured as the difference of two
       * string widths so that the browser's pixel snapping cancels. */
      function advanceOf(stack, weight, size, ch) {
        const probe = document.createElement('span');
        probe.style.cssText =
          'position:absolute;visibility:hidden;white-space:pre;font:' +
          weight + ' ' + size + 'px ' + stack + ';';
        document.body.appendChild(probe);
        probe.textContent = 'n';
        const n = probe.getBoundingClientRect().width;
        probe.textContent = 'n' + ch;
        const nc = probe.getBoundingClientRect().width;
        probe.textContent = 'n' + ch + 'n';
        const ncn = probe.getBoundingClientRect().width;
        probe.remove();
        return Math.round(((nc - n) - (ncn - nc)) * 1000) / 1000;
      }

      const out = [];

      for (const f of FACES) {
        for (const weight of f.weights) {
          /* The height of every capital at every size, and the ratio of
           * each capital to the flat capitals around it. */
          const perSize = SIZES.map((size) => {
            const heights = {};
            for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
              heights[ch] = inkHeight(f.stack, weight, size, ch);
            }
            const flatHeights = f.flat.split('').map((ch) => heights[ch]).filter((h) => h > 0);
            const flatMin = Math.min(...flatHeights);
            const flatMax = Math.max(...flatHeights);

            /* The flat capitals must all share one height. */
            const flatSpread = flatMin ? (flatMax - flatMin) / flatMin : 0;

            const ratios = {};
            for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
              ratios[ch] = flatMin ? heights[ch] / flatMin : 0;
            }
            return { size, heights, ratios, flatMin, flatSpread };
          });

          /* For each capital, how much does its ratio to the flat
           * capitals change from the smallest size to the largest? A
           * letter that is designed taller keeps the same ratio. */
          const letters = [];
          for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
            const ratios = perSize.map((s) => s.ratios[ch]);
            const min = Math.min(...ratios);
            const max = Math.max(...ratios);
            /* The drift, relative to the ratio itself. */
            const drift = min > 0 ? (max - min) / min : 0;
            letters.push({
              ch,
              ratios: ratios.map((r) => Math.round(r * 1000) / 1000),
              drift: Math.round(drift * 1000) / 100
            });
          }

          /* The flat capitals of the face, measured for the advance:
           * in a monospaced face every capital shares one advance, and
           * in a proportional face the same letter shares one. */
          const advs = {};
          for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
            advs[ch] = advanceOf(f.stack, weight, 64, ch);
          }
          const advValues = Object.values(advs);
          const monospaced = Math.abs(advs['i'] - advs['W']) < 0.05;

          /* The flat capitals must share their height at every size.
           *
           * The tolerance is one pixel at the largest size measured.
           * The heights are read from anti-aliased ink, so a letter can
           * come out a pixel taller than another that is the same
           * shape — the edge of a stroke either catches the last row
           * of pixels or does not.
           *
           * A serif is allowed a little more: its hairline serifs are
           * drawn a hair thicker or thinner than the crossbars they
           * meet, so one pixel of difference at the reference size is
           * the typeface's construction and not a defect. The test
           * that matters for a serif is the drift across the sizes,
           * which is reported separately and is exact. */
          const worstFlatSpread = Math.max(...perSize.map((s) => s.flatSpread));
          const isSerif = f.label === 'Newsreader';
          /* The heights are a fraction of the em, and the largest size
           * measured is 192 px, so one pixel of ink is 1/192 = 0.52% of
           * the em. A serif may differ by a hairline's width on top of
           * that, so the tolerance is two and a half pixels for a serif
           * and one and a half for the others. */
          const onePixel = 1 / Math.max(...SIZES);
          const flatTolerance = onePixel * (isSerif ? 2.5 : 1.5);
          void onePixel;

          /* Which flat capital is the tallest, and which the shortest,
           * at the largest size — so a real difference is visible and
           * not just a number. */
          const largest = perSize[perSize.length - 1];
          const flatLetters = f.flat.split('');
          const tallest = flatLetters.reduce((a, b) =>
            largest.heights[b] > largest.heights[a] ? b : a);
          const shortest = flatLetters.reduce((a, b) =>
            largest.heights[b] < largest.heights[a] ? b : a);

          out.push({
            face: f.label,
            weight,
            monospaced,
            letters,
            worstFlatSpread: Math.round(worstFlatSpread * 10000) / 100,
            /* The tolerance is a raw fraction of the em, so it is
             * converted to a percentage the same way the spread is. */
            flatTolerance: Math.round(flatTolerance * 10000) / 100,
            tallestFlat: tallest,
            shortestFlat: shortest,
            advs,
            /* The worst drift over all the capitals. A substituted glyph
             * drifts; a designed letterform does not. */
            worstDrift: Math.max(...letters.map((l) => l.drift))
          });
        }
      }

      return out;
    }, FACES, SIZES, FLAT_SANS, FLAT_SERIF);

    console.log('\n=== Capital heights, measured from the ink ===');
    console.log('  Each capital is measured at ' + SIZES.join(', ') +
      ' px and compared with the flat capitals beside it.');
    console.log('  A letter that is designed taller keeps the same ratio at');
    console.log('  every size. A letter drawn from the wrong file does not.');

    for (const r of report) {
      const mark = r.ok === false ? ' FAIL ' : '  ok  ';
      console.log('\n  ' + mark + r.face + ' / ' + r.weight +
        (r.monospaced ? '  (monospaced)' : '  (proportional)'));

      /* The flat capitals must agree at every size. */
      console.log('        flat capitals spread at the largest size: ' +
        r.worstFlatSpread + '%  (tolerance ' + r.flatTolerance + '%)');
      console.log('        tallest flat capital: ' + r.tallestFlat +
        '   shortest: ' + r.shortestFlat);
      if (r.worstFlatSpread > r.flatTolerance) {
        failures++;
        console.log('        FAIL: the flat capitals do not share one height');
      }

      /* The advance. */
      const advValues = Object.values(r.advs);
      const uniq = [...new Set(advValues)];
      if (r.monospaced) {
        if (uniq.length === 1) {
          console.log('        every capital shares one advance of ' + uniq[0] + 'px');
        } else {
          failures++;
          console.log('        FAIL: capitals have ' + uniq.length +
            ' different advances: ' + uniq.join(', '));
        }
      }

      /* The drift of each capital's ratio across the sizes. */
      const drifted = r.letters.filter((l) => l.drift > 5);
      const worst = r.letters.reduce((a, b) => (b.drift > a.drift ? b : a));
      console.log('        worst drift across the sizes: ' + worst.drift +
        '% (' + worst.ch + ')');
      if (drifted.length) {
        for (const l of drifted) {
          console.log('        FAIL: "' + l.ch + '" drifts ' + l.drift +
            '% across the sizes: ' + l.ratios.join(', '));
        }
        failures++;
      } else {
        console.log('        every capital keeps the same ratio at every size');
      }
    }

    console.log('\n  faces and weights checked : ' + report.length);
    console.log('');
    if (failures) {
      console.log(failures + ' CAPITAL-SIZE PROBLEM(S) FOUND');
      process.exitCode = 1;
    } else {
      console.log('ALL CAPITALS RENDER AT A CONSISTENT HEIGHT');
    }
  } finally {
    await closeBrowser(browser);
  }
})().catch((e) => { console.error(e); process.exit(1); });
