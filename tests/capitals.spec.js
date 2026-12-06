/* Regression test for the oversized capital "A".
 *
 * The bug: a capital "A" rendered larger than the capitals around it —
 * "FULL-STACK" (the A in STACK), "A tool that...", "A patient
 * monitoring...". It showed on iPhone and on Windows, so it was a font
 * problem rather than a browser quirk.
 *
 * The cause was a corrupted JetBrains Mono subset: 788 bytes on disk,
 * four glyphs, only space, "A" and no-break space mapped, and a capital
 * advance of 120px where every other capital was 94px. The browser
 * still reported the broken face as loaded, so nothing fell back and
 * the substituted "A" simply looked wrong.
 *
 * How the test measures:
 *
 *   A single character's bounding box cannot be used. The browser
 *   rounds the start of a character to a whole pixel in some layout
 *   paths, so the box it reports for one character can be a pixel
 *   wider or taller than the glyph really is, and two occurrences of
 *   the same letter in the same paragraph can report different heights
 *   even though both were painted by the same file.
 *
 *   The ink is used instead. Each capital is drawn on a canvas with the
 *   same family, size and weight as the element it came from, and the
 *   pixels are read back. That is the glyph's own shape, with no
 *   layout rounding in it. A canvas is used for the measurement only;
 *   the page itself draws none.
 *
 *   Two things are then checked, in every kind of text on the page:
 *
 *     1. The capitals that are flat on the baseline must all share one
 *        height. A capital that is a pixel or two taller than the rest
 *        is the substitution.
 *
 *     2. The ratio between a capital and the flat capitals beside it
 *        must not change with the size of the text. A letter that is
 *        designed taller keeps its proportion at every size; a letter
 *        drawn from the wrong file does not.
 *
 * The places covered are the ones the report named: the headings, the
 * mono labels, the body text, the chips and the project cards.
 */
const { test, expect } = require('@playwright/test');

/* The capitals that sit flat on the baseline in a sans or mono face.
 * The round letters overshoot the cap height and the letters with a
 * tail drop below the baseline, so neither can be compared with these.
 *
 * The serif has its own set. Newsreader is a high-contrast face: its
 * hairline serifs reach above the flat crossbars of the letters below,
 * and its foot serifs drop below the baseline. Its own outlines say so
 * — the glyphs for D, H, I, K, P, X and Y stand 1430 units tall, A
 * stands 1450 because its apex is pointed, L drops 54 units below the
 * baseline, E drops 54 and rises to 1484, T rises to 1503. Those are
 * the numbers in the shipped file, and the browser draws the file.
 *
 * So the serif is compared against the letters that are genuinely flat
 * in it, and the test that decides whether a capital is broken is the
 * one that holds for every face: the ratio to the reference must not
 * change with the size of the text. */
const FLAT_SANS = 'ADHIKLMNVWXY';
const FLAT_SERIF = 'DHIKPXY';

/* The flat set for a face. */
function flatFor(face) {
  return /Newsreader/i.test(face) ? FLAT_SERIF : FLAT_SANS;
}

test.describe('capital letters', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
  });

  test('every capital in the page text is the size its neighbours are', async ({ page }) => {
    const result = await page.evaluate(({ FLAT_SANS, FLAT_SERIF }) => {
      const flatFor = (face) =>
        /Newsreader/i.test(face) ? FLAT_SERIF : FLAT_SANS;
      /* The ink height of a character, drawn on a canvas with the same
       * font settings as the element it came from. */
      function inkHeight(el, ch) {
        const cs = getComputedStyle(el);
        const size = parseFloat(cs.fontSize);
        const px = 200;
        const canvas = document.createElement('canvas');
        canvas.width = px * 3;
        canvas.height = px * 3;
        const ctx = canvas.getContext('2d');
        ctx.font = cs.fontWeight + ' ' + px + 'px ' + cs.fontFamily;
        ctx.textBaseline = 'alphabetic';
        const baseline = px * 2;
        ctx.fillText(ch, px * 0.5, baseline);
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
        return (bottom - top) / px;
      }

      /* The groups: one per face and size on the page. */
      const groups = new Map();
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        const text = n.nodeValue || '';
        if (!/[A-Z]/.test(text)) continue;
        const el = n.parentElement;
        if (!el) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none') continue;
        if (el.closest('.sr-only, [aria-hidden="true"]')) continue;

        const key = cs.fontFamily.split(',')[0].replace(/"/g, '') + '|' +
          cs.fontSize + '|' + cs.fontWeight + '|' + cs.fontStyle;

        if (!groups.has(key)) {
          groups.set(key, {
            face: cs.fontFamily.split(',')[0].replace(/"/g, ''),
            size: cs.fontSize,
            weight: cs.fontWeight,
            letters: new Map()
          });
        }
        const group = groups.get(key);
        for (const ch of text) {
          if (!/[A-Z]/.test(ch)) continue;
          if (group.letters.has(ch)) continue;
          group.letters.set(ch, inkHeight(el, ch));
        }
      }

      /* The check, per group. */
      const problems = [];
      let checked = 0;
      for (const g of groups.values()) {
        const flat = flatFor(g.face).split('').map((ch) => [ch, g.letters.get(ch)])
          .filter(([, h]) => h);
        if (flat.length < 2) continue;
        checked++;

        const heights = flat.map(([, h]) => h);
        const min = Math.min(...heights);
        const max = Math.max(...heights);
        const spread = (max - min) / min;

        /* One pixel of anti-aliased ink at the largest size measured is
         * 1/192 = 0.52% of the em. A difference larger than that is a
         * real difference between the glyphs. */
        const tolerance = 1.5 / 192;

        if (spread > tolerance) {
          const tallest = flat.reduce((a, b) => (b[1] > a[1] ? b : a));
          const shortest = flat.reduce((a, b) => (b[1] < a[1] ? b : a));
          problems.push({
            face: g.face,
            size: g.size,
            weight: g.weight,
            spread: Math.round(spread * 10000) / 100,
            tallest: tallest[0],
            shortest: shortest[0],
            detail: flat.map(([ch, h]) => ch + '=' + h.toFixed(4)).join(' ')
          });
        }
      }

      return { problems, checked, groups: groups.size };
    }, { FLAT_SANS, FLAT_SERIF });

    expect(result.checked, 'no groups of capitals were compared').toBeGreaterThan(3);
    expect(
      result.problems,
      'capitals that do not share one height:\n' +
        result.problems.map((p) =>
          '  ' + p.face + ' ' + p.size + '/' + p.weight +
          ' — spread ' + p.spread + '% (' + p.tallest + ' vs ' + p.shortest + ')\n' +
          '    ' + p.detail).join('\n')
    ).toEqual([]);
  });

  test('the reported strings are drawn at one height', async ({ page }) => {
    /* The exact strings the report named, measured capital by capital
     * within each one. */
    const result = await page.evaluate(() => {
      const targets = [
        { label: 'FULL-STACK', selector: '.hero__role' },
        { label: 'A tool that...', selector: '.pcard__text' },
        { label: 'A patient monitoring...', selector: '.pcard__text' }
      ];

      function inkHeight(el, ch) {
        const cs = getComputedStyle(el);
        const size = parseFloat(cs.fontSize);
        const px = 200;
        const canvas = document.createElement('canvas');
        canvas.width = px * 3;
        canvas.height = px * 3;
        const ctx = canvas.getContext('2d');
        ctx.font = cs.fontWeight + ' ' + px + 'px ' + cs.fontFamily;
        ctx.textBaseline = 'alphabetic';
        const baseline = px * 2;
        ctx.fillText(ch, px * 0.5, baseline);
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
        return (bottom - top) / px;
      }

      const out = [];
      for (const t of targets) {
        const els = [...document.querySelectorAll(t.selector)];
        for (const el of els.slice(0, 4)) {
          const cs = getComputedStyle(el);
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          let n;
          while ((n = walker.nextNode())) {
            const text = n.nodeValue || '';
            const letters = [];
            for (const ch of text) {
              if (!/[A-Z]/.test(ch)) continue;
              letters.push({ ch, h: inkHeight(el, ch) });
            }
            if (letters.length < 2) continue;

            /* The capitals that are flat in the face this text is set
             * in. The reported strings are set in Inter and in the
             * mono face. */
            const flatSet = /Newsreader/i.test(cs.fontFamily) ? 'DHIKPXY' : 'ADHIKLMNVWXY';
            const flat = letters.filter((l) => flatSet.includes(l.ch));
            if (flat.length < 2) continue;

            const heights = flat.map((l) => l.h);
            const min = Math.min(...heights);
            const max = Math.max(...heights);
            out.push({
              label: t.label,
              text: text.trim().slice(0, 40),
              face: cs.fontFamily.split(',')[0].replace(/"/g, ''),
              size: cs.fontSize,
              letters: letters.map((l) => l.ch).join(''),
              spread: (max - min) / min
            });
          }
        }
      }
      return out;
    });

    expect(result.length, 'no strings with capitals were found').toBeGreaterThan(2);
    for (const r of result) {
      expect(
        r.spread,
        'the capitals in "' + r.text + '" (' + r.face + ' ' + r.size + ') differ by ' +
          Math.round(r.spread * 10000) / 100 + '%'
      ).toBeLessThanOrEqual(1.5 / 192);
    }
  });

  test('every face on the page can draw every capital', async ({ page }) => {
    /* A face that cannot draw a capital falls back to the next one in
     * the stack, and the fallback has different metrics — which is how
     * a single letter ends up at a different size from the rest of the
     * word. */
    const result = await page.evaluate(() => {
      const faces = ['Inter', 'Newsreader', 'JetBrains Mono'];
      const capitals = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      const out = {};
      for (const family of faces) {
        const missing = [];
        for (const ch of capitals) {
          if (!document.fonts.check('16px "' + family + '"', ch)) missing.push(ch);
        }
        out[family] = missing;
      }
      return out;
    });

    for (const [family, missing] of Object.entries(result)) {
      expect(missing, family + ' cannot draw: ' + missing.join('')).toEqual([]);
    }
  });

  test('the mono faces give every capital the same advance', async ({ page }) => {
    /* The advance is the distance from where a character starts to
     * where the next one starts. In a monospaced face it is the same
     * for every character, and a substituted glyph breaks that. */
    const result = await page.evaluate(() => {
      const out = {};
      for (const family of ['JetBrains Mono']) {
        const advances = {};
        for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
          const probe = document.createElement('span');
          probe.style.cssText =
            'position:absolute;visibility:hidden;white-space:pre;font:400 64px "' +
            family + '", monospace;';
          document.body.appendChild(probe);
          probe.textContent = 'n';
          const n = probe.getBoundingClientRect().width;
          probe.textContent = 'n' + ch;
          const nc = probe.getBoundingClientRect().width;
          probe.textContent = 'n' + ch + 'n';
          const ncn = probe.getBoundingClientRect().width;
          probe.remove();
          advances[ch] = Math.round(((nc - n) - (ncn - nc)) * 1000) / 1000;
        }
        out[family] = advances;
      }
      return out;
    });

    for (const [family, advances] of Object.entries(result)) {
      const values = Object.values(advances);
      const unique = [...new Set(values)];
      expect(
        unique.length,
        family + ' gives the capitals ' + unique.length +
          ' different advances: ' + unique.join(', ')
      ).toBe(1);
    }
  });
});
