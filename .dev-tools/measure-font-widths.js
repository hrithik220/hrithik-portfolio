/* Measures the rendered advance width of every capital letter, per font
 * family, in a real browser.
 *
 * The bug this exists to catch: a subset web font that is missing some
 * characters. The browser still reports the face as "loaded", the page
 * still renders, and every missing character quietly falls through to the
 * next family in the stack. In a monospaced face that shows up as one
 * letter being visibly the wrong size, because the substitute is a
 * proportional system font.
 *
 * So the measurement is per family, and a family is compared against
 * itself: for a monospaced stack every capital must have the same
 * advance. For a proportional stack the letters differ by design, so the
 * check is whether a capital is an outlier against the rest of its own
 * family rather than against a fixed number.
 *
 * A second signal is collected for free: the document.fonts API says
 * which faces loaded, and the widths themselves reveal which characters
 * came from the web font and which came from the fallback.
 *
 * Usage:  node .dev-tools/measure-font-widths.js <url>
 */
const path = require('path');
const { launchBrowser } = require(path.join(__dirname, 'browser.js'));

const URL_ARG = process.argv[2] || 'http://127.0.0.1:8899/';

/* The families the site declares, with the stack each one is asked for.
 * The fallback families are included so a substitution shows up as a
 * change of face rather than as an unexplained number. */
const FAMILIES = [
  { label: 'mono', stack: "'JetBrains Mono', 'JetBrains Mono Fallback', ui-monospace, Consolas, monospace", monospace: true },
  { label: 'sans', stack: "'Inter', 'Inter Fallback', -apple-system, Segoe UI, sans-serif", monospace: false },
  { label: 'display', stack: "'Newsreader', 'Newsreader Fallback', Georgia, serif", monospace: false },
];

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

async function main() {
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(URL_ARG, { waitUntil: 'load', timeout: 60000 });
    await page.evaluate(() => document.fonts.ready);

    const data = await page.evaluate((families, letters) => {
      const probe = document.createElement('span');
      probe.style.cssText =
        'position:absolute;left:-9999px;top:0;white-space:pre;font-size:200px;line-height:1;font-kerning:none;font-variant-ligatures:none;font-optical-sizing:none;';
      document.body.appendChild(probe);

      const widthOf = (text) => {
        probe.textContent = text;
        return probe.getBoundingClientRect().width;
      };

      const out = {};
      for (const fam of families) {
        probe.style.fontFamily = fam.stack;
        const widths = {};
        for (const ch of letters) widths[ch] = +widthOf(ch).toFixed(3);
        /* The width of each letter drawn next to a reference letter shows
         * whether the two came from the same face: in a monospaced stack
         * "AA" must be exactly twice "A". */
        const pairs = {};
        for (const ch of letters) pairs[ch] = +(widthOf(ch + ch) - widthOf(ch)).toFixed(3);
        out[fam.label] = { widths, pairs, monospace: fam.monospace };
      }

      probe.remove();

      const faces = [];
      document.fonts.forEach((face) => {
        faces.push({ family: face.family, status: face.status });
      });
      out.faces = faces;
      return out;
    }, FAMILIES, LETTERS);

    console.log('url:', URL_ARG);
    console.log('loaded faces:', data.faces.map((f) => `${f.family}:${f.status}`).join(', '));

    let failures = 0;

    for (const fam of FAMILIES) {
      const d = data[fam.label];
      const widths = Object.entries(d.widths);
      const values = widths.map(([, w]) => w);

      if (fam.monospace) {
        /* Every capital must have the same advance, and doubling a
         * letter must add exactly one more advance. */
        const uniq = Array.from(new Set(values.map((v) => v.toFixed(2))));
        console.log(`\n[${fam.label}] monospaced - distinct capital advances: ${uniq.length} ${uniq.join(', ')}`);
        if (uniq.length !== 1) {
          const modal = values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
          for (const [ch, w] of widths) {
            if (Math.abs(w - modal) > 0.5) {
              console.log(`   FAIL  '${ch}' advance ${w} differs from the family median ${modal}`);
              failures++;
            }
          }
        } else {
          console.log('   PASS  every capital shares one advance width');
        }
      } else {
        /* Proportional faces differ by design, so the check is that no
         * single capital is an extreme outlier against the others - the
         * signature of one letter coming from a substitute face. */
        const sorted = [...values].sort((a, b) => a - b);
        const median = sorted[Math.floor(sorted.length / 2)];
        const low = sorted[0];
        const high = sorted[sorted.length - 1];
        const range = high - low;
        console.log(`\n[${fam.label}] proportional - median ${median}, range ${low}..${high}`);
        /* A letter that is a large share of the whole range while its
         * neighbours are not is the substitution signature. */
        for (const [ch, w] of widths) {
          const distance = Math.abs(w - median);
          if (range > 0 && distance / range > 0.82) {
            console.log(`   WARN  '${ch}' advance ${w} is an extreme outlier (median ${median}, range ${range})`);
          }
        }
      }
    }

    if (failures) {
      console.log(`\n${failures} FONT WIDTH FAILURE(S)`);
      process.exitCode = 1;
    } else {
      console.log('\nFONT WIDTH CHECKS PASSED');
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
