/**
 * Subsets and instances the self-hosted web fonts.
 *
 * Why this exists
 * ---------------
 * The initial payload on a phone was 573 KB, over the 500 KB budget. After
 * the hero portrait preload was corrected, the largest remaining
 * contributors were the fonts themselves:
 *
 *     newsreader-var-italic-latin.woff2   61.8 KB
 *     inter-var-latin.woff2               47.1 KB
 *     newsreader-var-latin.woff2          26.6 KB
 *     jetbrains-mono-var-latin.woff2       1.6 KB
 *                                    ----  137.1 KB
 *
 * Two things made those files larger than they needed to be.
 *
 * 1. They carried every glyph in the latin subset, while the page renders
 *    only 131 distinct characters. The subsetter keeps exactly those,
 *    plus printable ASCII so that text injected at runtime — the contact
 *    form's own validation messages, for instance — never falls back to a
 *    system face in the middle of a word.
 *
 * 2. They carried variation axes the page never varies. The CSS uses
 *    Newsreader at weights 400 and 500 and Inter at weights 400 to 600;
 *    the files shipped the full 200..800 and 100..900 ranges. The optical
 *    size axis was the expensive one: every glyph in Newsreader stores a
 *    separate outline per optical size, so pinning it to the size the
 *    display type actually renders at turns a variable font into a static
 *    one and removes those extra outlines.
 *
 *    The italic face has no weight axis at all — its only axis is optical
 *    size — so pinning it is what makes it small.
 *
 * The optical size is pinned at 72, the top of Newsreader's range. The
 * display type renders at 41 to 74 pixels, and Newsreader's optical size
 * is designed so that the largest setting carries the display cut: fine
 * details in the letterforms stay open at hero sizes instead of closing
 * up into a blob. Pinning at the top therefore matches what the page
 * actually shows at its largest.
 *
 * The script reads from `.dev-tools/fonts-backup`, which holds the
 * pristine files, so it can be re-run at any time and always produces
 * the same result rather than compounding an earlier subset.
 *
 * Usage:  node .dev-tools/subset-fonts.js
 */

const fs = require('fs');
const path = require('path');
const subsetFont = require('subset-font');
const wawoff2 = require('wawoff2');

const ROOT = path.join(__dirname, '..');
const HTML = path.join(ROOT, 'index.html');
const FONT_DIR = path.join(ROOT, 'assets', 'fonts');
const BACKUP_DIR = path.join(__dirname, 'fonts-backup');

/* Printable ASCII plus the typographic characters the copy uses. */
const ALWAYS = [
  ...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)),
  '\u00A0', '\u00A9', '\u00AE', '\u00B0', '\u00B7', '\u00BD', '\u00BC',
  '\u2013', '\u2014', '\u2018', '\u2019', '\u201C', '\u201D',
  '\u2022', '\u2026', '\u2192', '\u2190', '\u00D7', '\u00F7',
  '\u20B9', '\u20AC', '\u2212', '\u2248', '\u2260', '\u2264', '\u2265',
  '\u0394', '\u03A9', '\u03BC', '\u00B1', '\u221A', '\u221E',
  '\u2009', '\u200A', '\u200B', '\uFEFF',
];

const ENTITIES = {
  '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'",
  '&nbsp;': '\u00A0', '&mdash;': '\u2014', '&ndash;': '\u2013',
  '&hellip;': '\u2026', '&rarr;': '\u2192', '&larr;': '\u2190',
  '&times;': '\u00D7', '&middot;': '\u00B7', '&copy;': '\u00A9',
  '&bull;': '\u2022', '&rsquo;': '\u2019', '&lsquo;': '\u2018',
  '&ldquo;': '\u201C', '&rdquo;': '\u201D', '&eacute;': '\u00E9',
  '&euro;': '\u20AC', '&deg;': '\u00B0', '&plusmn;': '\u00B1',
  '&frac12;': '\u00BD', '&frac14;': '\u00BC',
};

function decodeEntities(text) {
  return text.replace(/&[#a-zA-Z0-9]+;/g, (m) => {
    if (ENTITIES[m]) return ENTITIES[m];
    const num = /^&#(\d+);$/.exec(m);
    if (num) return String.fromCodePoint(Number(num[1]));
    return m;
  });
}

/* The visible text of the page. Script and style bodies are removed
   first, because their contents are never rendered as text. */
function pageText() {
  let html = fs.readFileSync(HTML, 'utf8');
  html = html.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  html = html.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  html = html.replace(/<!--[\s\S]*?-->/g, ' ');
  html = html.replace(/<[^>]+>/g, ' ');
  return decodeEntities(html);
}

function charset(text) {
  const set = new Set(ALWAYS);
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (code < 32 || code === 127) continue;
    set.add(ch);
  }
  return Array.from(set).sort().join('');
}

/* Checks that a buffer is a WOFF2 file the browser will accept.

   The magic bytes are not enough. The broken roman Newsreader subset
   carried the correct `wOF2` signature and a plausible table count, and
   still failed to load in the browser, because the compressed glyf and
   loca streams inside it were inconsistent.

   The check therefore does two things: it confirms the header, and it
   decompresses the file and confirms the result is a real SFNT with
   outlines in it. A file that fails either test is rejected before it
   can be written. */
async function isWellFormedWoff2(buf) {
  if (buf.length < 48) return false;
  if (buf.slice(0, 4).toString('ascii') !== 'wOF2') return false;

  const declaredLength = buf.readUInt32BE(8);
  if (declaredLength !== buf.length) return false;

  const numTables = buf.readUInt16BE(12);
  if (!numTables || numTables > 512) return false;

  let sfnt;
  try {
    sfnt = Buffer.from(await wawoff2.decompress(buf));
  } catch (e) {
    return false;
  }

  if (!sfnt || sfnt.length < 12) return false;
  const tables = sfnt.readUInt16BE(4);
  const tags = [];
  for (let i = 0; i < tables; i++) {
    const rec = 12 + i * 16;
    if (rec + 16 > sfnt.length) return false;
    tags.push(sfnt.slice(rec, rec + 4).toString('ascii'));
  }
  /* A font with no outlines cannot render anything. */
  if (!tags.includes('glyf') && !tags.includes('CFF ')) return false;
  const range = tableRange(sfnt, 'glyf');
  return range[1] > range[0];
}

function tableRange(sfnt, tag) {
  const tables = sfnt.readUInt16BE(4);
  for (let i = 0; i < tables; i++) {
    const rec = 12 + i * 16;
    if (sfnt.slice(rec, rec + 4).toString('ascii') === tag) {
      const offset = sfnt.readUInt32BE(rec + 8);
      const length = sfnt.readUInt32BE(rec + 12);
      return [offset, offset + length];
    }
  }
  return [0, 0];
}

/* Each face, and how its axes should be pinned.
   `wght` is clamped to the range the stylesheet actually uses; `opsz` is
   pinned to a single value so the font becomes static. */
const FACES = [
  {
    file: 'newsreader-var-latin.woff2',
    note: 'display roman',
    axes: { wght: { min: 400, max: 500 }, opsz: 72 },
    /* The roman Newsreader is the one face that cannot be subset by
       character. Removing glyphs from it produces a file the browser
       rejects outright — it loads as "a network error" and the heading
       falls back to a system serif. Every axis combination failed the
       same way, and every output format failed the same way, so it is
       the glyph removal itself and not the instancing.

       Keeping all the glyphs and instancing the axes instead gives a
       valid 7 KB file, down from 26.6 KB, because the weight and
       optical-size axes are what carried the weight. */
    keepAllGlyphs: true,
  },
  {
    file: 'newsreader-var-italic-latin.woff2',
    note: 'display italic (hero heading)',
    axes: { opsz: 72 },
  },
  {
    file: 'inter-var-latin.woff2',
    note: 'body',
    axes: { wght: { min: 400, max: 600 } },
  },
  {
    file: 'jetbrains-mono-var-latin.woff2',
    note: 'labels',
    axes: { wght: { min: 400, max: 600 } },
  },
];

async function main() {
  if (!fs.existsSync(BACKUP_DIR)) {
    console.error(
      'Missing pristine font backup at ' + BACKUP_DIR + '\n' +
      'Restore the original .woff2 files there before running this script.'
    );
    process.exit(1);
  }

  const text = pageText();
  const chars = charset(text);
  console.log('page vocabulary:', chars.length, 'distinct characters');

  const report = [];

  for (const face of FACES) {
    const backup = path.join(BACKUP_DIR, face.file);
    if (!fs.existsSync(backup)) {
      console.error('No pristine copy of', face.file, 'in the backup directory.');
      process.exit(1);
    }
    const buf = fs.readFileSync(backup);
    const before = buf.length;

    const opts = {
      targetFormat: 'woff2',
      variationAxes: face.axes,
    };
    if (face.keepAllGlyphs) opts.keepAllGlyphs = true;

    const out = await subsetFont(buf, face.keepAllGlyphs ? undefined : chars, opts);

    /* Check the result before it is written. A subsetter can emit a file
       the browser refuses to load, and a font that fails to load is
       invisible: the page still renders, in the fallback face, and the
       only symptom is that the design is quietly wrong. So the output is
       parsed here and rejected if it is not a well-formed WOFF2. */
    if (!(await isWellFormedWoff2(out))) {
      console.error('Refusing to write a malformed font:', face.file);
      process.exit(1);
    }

    fs.writeFileSync(path.join(FONT_DIR, face.file), out);
    const after = out.length;

    report.push({
      face: face.file,
      note: face.note,
      beforeKB: +(before / 1024).toFixed(1),
      afterKB: +(after / 1024).toFixed(1),
    });
    console.log(
      face.file.padEnd(38),
      (before / 1024).toFixed(1).padStart(6) + ' KB ->',
      (after / 1024).toFixed(1).padStart(6) + ' KB',
      '(' + face.note + ')'
    );
  }

  const totalBefore = report.reduce((a, r) => a + r.beforeKB, 0);
  const totalAfter = report.reduce((a, r) => a + r.afterKB, 0);
  console.log(
    '\ntotal fonts:', totalBefore.toFixed(1), 'KB ->', totalAfter.toFixed(1), 'KB',
    '(saved ' + (totalBefore - totalAfter).toFixed(1) + ' KB)'
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
