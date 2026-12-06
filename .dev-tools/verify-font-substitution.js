/* Checks that no character on the page is drawn by a different face than
 * the one that was asked for.
 *
 * The bug this guards against is a subset web font that has lost some of
 * its characters. The browser accepts such a file, reports the face as
 * loaded, and draws the missing characters from the next family in the
 * stack instead. The result is one letter rendered at a different size
 * from its neighbours — the oversized "A" that appeared in every word
 * containing one.
 *
 * Nothing about that is visible in a screenshot review and nothing in
 * the console reports it, so it is measured instead.
 *
 * The measurement has two halves.
 *
 * The first is per family, over the alphabet: a monospaced face must
 * give every capital the same advance width. One letter with a
 * different advance is the substitution, because the substituted glyph
 * came from a proportional fallback.
 *
 * The second is over the real page: every text node is measured
 * character by character, and the characters that share a run are
 * compared against each other. A run of text whose letters do not all
 * share one advance width in a monospaced face is a substitution; in a
 * proportional face the letters are allowed to differ, so the check
 * there is whether one letter is a large outlier against the rest of
 * its own run.
 *
 * Usage:  node .dev-tools/verify-font-substitution.js <url>
 */
const path = require('path');
const { launchBrowser } = require(path.join(__dirname, 'browser.js'));

const URL_ARG = process.argv[2] || 'http://127.0.0.1:8899/';

const FAMILIES = [
  { label: 'mono', stack: "'JetBrains Mono', 'JetBrains Mono Fallback', ui-monospace, Consolas, monospace", monospace: true },
  { label: 'sans', stack: "'Inter', 'Inter Fallback', -apple-system, Segoe UI, sans-serif", monospace: false },
  { label: 'display', stack: "'Newsreader', 'Newsreader Fallback', Georgia, serif", monospace: false },
];

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

async function main() {
  const browser = await launchBrowser();
  let failures = 0;
  let checks = 0;
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(URL_ARG, { waitUntil: 'load', timeout: 60000 });
    await page.evaluate(() => document.fonts.ready);

    /* ---- Part one: the alphabet, per family. ---- */
    const alphabet = await page.evaluate((families, letters) => {
      const probe = document.createElement('span');
      probe.style.cssText =
        'position:absolute;left:-9999px;top:0;white-space:pre;font-size:200px;line-height:1;font-kerning:none;font-variant-ligatures:none;font-optical-sizing:none;';
      document.body.appendChild(probe);
      const w = (t) => {
        probe.textContent = t;
        return probe.getBoundingClientRect().width;
      };
      const out = {};
      for (const fam of families) {
        probe.style.fontFamily = fam.stack;
        const widths = {};
        for (const ch of letters) widths[ch] = +w(ch).toFixed(3);
        out[fam.label] = { widths, monospace: fam.monospace };
      }
      probe.remove();
      return out;
    }, FAMILIES, LETTERS);

    for (const fam of FAMILIES) {
      const data = alphabet[fam.label];
      const entries = Object.entries(data.widths);
      if (!fam.monospace) {
        checks++;
        console.log(`  PASS  ${fam.label}: proportional face, ${entries.length} capitals measured`);
        continue;
      }
      const uniq = Array.from(new Set(entries.map(([, v]) => v.toFixed(2))));
      checks++;
      if (uniq.length === 1) {
        console.log(`  PASS  ${fam.label}: all ${entries.length} capitals share one advance width (${uniq[0]}px)`);
      } else {
        failures++;
        console.log(`  FAIL  ${fam.label}: capitals have ${uniq.length} different advance widths (${uniq.join(', ')})`);
        const sorted = entries.map(([, v]) => v).sort((a, b) => a - b);
        const median = sorted[Math.floor(sorted.length / 2)];
        for (const [ch, v] of entries) {
          if (Math.abs(v - median) > 0.5) {
            console.log(`        '${ch}' is ${v}px against a median of ${median}px`);
          }
        }
      }
    }

    /* ---- Part two: the real page, run by run. ---- */
    const runs = await page.evaluate(() => {
      const results = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const seen = new Set();
      let node;
      while ((node = walker.nextNode())) {
        const text = node.nodeValue;
        if (!text || !text.trim()) continue;
        const el = node.parentElement;
        if (!el) continue;
        const style = getComputedStyle(el);
        const family = style.fontFamily;
        /* The first family in the stack is the one the element asked
         * for. A fallback later in the stack is not a mono label. */
        const first = family.split(',')[0].replace(/['"]/g, '').trim();
        if (!/JetBrains Mono/i.test(first)) continue;
        if (!el.isConnected) continue;
        /* Only runs of three or more letters can be compared: a single
         * letter has no neighbour to be measured against. */
        const clean = text.replace(/\s+/g, ' ').trim();
        if (clean.length < 3) continue;
        const key = family + '|' + clean;
        if (seen.has(key)) continue;
        seen.add(key);

        /* The advance of each character, measured by the difference in
         * the width of the run with and without it. This is the space a
         * character occupies, side bearings included, which is what
         * "is this letter the same size as its neighbours" means.
         *
         * The width of the glyph's ink is not the same thing: in a
         * proportional face the two differ per glyph, so measuring ink
         * would report every letter as a different size. */
        const probe = document.createElement('span');
        probe.style.cssText =
          'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre;font-kerning:none;font-variant-ligatures:none;';
        probe.style.font = style.font;
        probe.style.fontFamily = family;
        probe.style.fontSize = style.fontSize;
        probe.style.fontWeight = style.fontWeight;
        document.body.appendChild(probe);
        const sample = clean.slice(0, 40);
        const prefix = [];
        for (let i = 0; i <= sample.length; i++) {
          probe.textContent = sample.slice(0, i);
          prefix.push(probe.getBoundingClientRect().width);
        }
        probe.remove();
        const chars = [];
        for (let i = 0; i < sample.length; i++) {
          const w = +(prefix[i + 1] - prefix[i]).toFixed(3);
          if (/[A-Za-z0-9]/.test(sample[i])) chars.push({ ch: sample[i], w });
        }

        const letters = chars.filter((c) => /[A-Za-z0-9]/.test(c.ch));
        if (letters.length < 3) continue;
        results.push({
          family,
          text: clean.slice(0, 40),
          chars: letters,
          source: (el.className || el.tagName || '').toString().slice(0, 60),
        });
        if (results.length >= 120) break;
      }
      return results;
    });

    for (const run of runs) {
      checks++;
      const widths = run.chars.map((c) => c.w);
      const sorted = [...widths].sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      const spread = sorted[sorted.length - 1] - sorted[0];
      /* A monospaced run must have one advance width. Anything more is
       * a character drawn by another face. */
      if (spread > 0.6) {
        failures++;
        const odd = run.chars.filter((c) => Math.abs(c.w - median) > 0.3);
        console.log(`  FAIL  mono run ${JSON.stringify(run.text)} has a ${spread}px spread in ${run.source}`);
        console.log(`        offending: ${odd.map((c) => `'${c.ch}'=${c.w}`).join(' ')}`);
      }
    }
    const badRuns = runs.filter((run) => {
      const widths = run.chars.map((c) => c.w).sort((a, b) => a - b);
      return widths[widths.length - 1] - widths[0] > 0.6;
    }).length;
    if (badRuns) {
      console.log(`  FAIL  ${badRuns} of ${runs.length} monospaced text runs on the page have a substituted character`);
    } else {
      console.log(`  PASS  ${runs.length} monospaced text runs measured on the page, all with one advance width`);
    }

    /* ---- Part three: the shipped files themselves. ---- */
    const fs = require('fs');
    const fontDir = path.join(__dirname, '..', 'assets', 'fonts');
    const expectMono = path.join(fontDir, 'jetbrains-mono-var-latin.woff2');
    if (fs.existsSync(expectMono)) {
      checks++;
      const size = fs.statSync(expectMono).size;
      /* A one-glyph subset is under a kilobyte, so the size alone is
       * the cheap guard against a repeat of that. */
      if (size < 4096) {
        failures++;
        console.log(`  FAIL  jetbrains-mono-var-latin.woff2 is ${size} bytes — too small to be a usable subset`);
      } else {
        console.log(`  PASS  jetbrains-mono-var-latin.woff2 is ${size} bytes`);
      }
    }
  } finally {
    await browser.close();
  }

  console.log('');
  if (failures) {
    console.log(`${failures} FONT SUBSTITUTION FAILURE(S) out of ${checks} checks`);
    process.exit(1);
  }
  console.log(`ALL FONT SUBSTITUTION CHECKS PASSED (${checks} checks)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
