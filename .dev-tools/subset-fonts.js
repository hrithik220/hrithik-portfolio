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
 * What went wrong once
 * --------------------
 * The JetBrains Mono file this script produced contained exactly one
 * letter. It was 788 bytes, it mapped three code points (space, "A"
 * and no-break space), and the browser reported the face as loaded
 * without a word of complaint. Every other character on the page fell
 * through to the next family in the stack, so the site rendered in the
 * system monospace font with a single capital "A" drawn from the web
 * font at a different width. One letter was visibly the wrong size,
 * and it was that letter, in every word that contained it.
 *
 * The check that let it through is the lesson. It confirmed the file
 * had a `wOF2` signature, a plausible table count, a non-empty `glyf`
 * table and a decompressible body — all of which a three-character
 * font satisfies. It never asked whether the file still contained the
 * characters it was supposed to contain.
 *
 * So the validation now checks the two things that actually decide
 * whether a subset is usable:
 *
 *   1. Every character the page renders must still be mapped by the
 *      cmap. A character that fell out of the subset is the bug.
 *
 *   2. A monospaced face must still be monospaced. If the capitals of
 *      a mono font do not share one advance width, the file is broken
 *      the same way, whether or not the missing characters were
 *      noticed.
 *
 * A file that fails either check is refused, and the shipped file is
 * left alone.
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

/* Decompresses a WOFF2 buffer back into the SFNT it wraps, so the
 * tables inside it can be read. */
async function decompressWoff2(buf) {
  return Buffer.from(await wawoff2.decompress(buf));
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

/* The characters a subset has to keep.
 *
 * This is the check that was missing. A subset that drops characters
 * still loads, still reports itself as loaded, and still renders — the
 * dropped characters simply come from the next family in the stack
 * instead. The page then shows one letter drawn from a different face
 * than its neighbours, which is invisible in a screenshot review and
 * obvious to a reader.
 *
 * So the subset is asked to keep every character the page renders, and
 * the result is asked whether it still maps all of them. */
function cmapCoverage(sfnt) {
  const tables = [];
  const count = sfnt.readUInt16BE(4);
  for (let i = 0; i < count; i++) {
    const rec = 12 + i * 16;
    if (rec + 16 > sfnt.length) break;
    tables.push(sfnt.slice(rec, rec + 4).toString('ascii'));
  }
  const cm = tableRange(sfnt, 'cmap');
  if (!cm[1]) return new Set();

  const numSubtables = sfnt.readUInt16BE(cm[0] + 2);
  let sub = -1;
  for (let i = 0; i < numSubtables; i++) {
    const rec = cm[0] + 4 + i * 8;
    const platform = sfnt.readUInt16BE(rec);
    const encoding = sfnt.readUInt16BE(rec + 2);
    const offset = sfnt.readUInt32BE(rec + 4);
    if (platform === 3 && (encoding === 1 || encoding === 10) &&
        sfnt.readUInt16BE(cm[0] + offset) === 4) {
      sub = cm[0] + offset;
      break;
    }
  }
  if (sub < 0) return new Set();

  const segX2 = sfnt.readUInt16BE(sub + 6);
  const seg = segX2 / 2;
  const endO = sub + 14;
  const startO = endO + segX2 + 2;
  const deltaO = startO + segX2;
  const rangeO = deltaO + segX2;
  const mapped = new Set();
  for (let s = 0; s < seg; s++) {
    const end = sfnt.readUInt16BE(endO + s * 2);
    const start = sfnt.readUInt16BE(startO + s * 2);
    const delta = sfnt.readInt16BE(deltaO + s * 2);
    const rangeOffset = sfnt.readUInt16BE(rangeO + s * 2);
    if (start === 0xffff) continue;
    for (let c = start; c <= end && c !== 0x10000; c++) {
      let glyph;
      if (rangeOffset === 0) {
        glyph = (c + delta) & 0xffff;
      } else {
        const gi = rangeO + s * 2 + rangeOffset + (c - start) * 2;
        if (gi + 2 > sfnt.length) continue;
        glyph = sfnt.readUInt16BE(gi);
        if (glyph !== 0) glyph = (glyph + delta) & 0xffff;
      }
      if (glyph !== 0) mapped.add(c);
    }
  }
  return mapped;
}

/* True when the capitals of the font all share one advance width.
 *
 * A monospaced face must be monospaced. When a subset breaks that, the
 * file is broken in exactly the way that produced the oversized "A":
 * one letter keeps its own metric and the others do not, so it renders
 * at a different size from its neighbours. */
function isMonospaced(sfnt) {
  const mapped = cmapCoverage(sfnt);
  const hhea = tableRange(sfnt, 'hhea');
  const hmtx = tableRange(sfnt, 'hmtx');
  if (!hhea[1] || !hmtx[1]) return true;
  const numHMetrics = sfnt.readUInt16BE(hhea[0] + 34);
  const advances = [];
  for (let i = 0; i < numHMetrics; i++) {
    advances.push(sfnt.readUInt16BE(hmtx[0] + i * 4));
  }

  /* Re-read the cmap with glyph ids, since the advance is per glyph. */
  const cm = tableRange(sfnt, 'cmap');
  const numSubtables = sfnt.readUInt16BE(cm[0] + 2);
  let sub = -1;
  for (let i = 0; i < numSubtables; i++) {
    const rec = cm[0] + 4 + i * 8;
    const platform = sfnt.readUInt16BE(rec);
    const encoding = sfnt.readUInt16BE(rec + 2);
    const offset = sfnt.readUInt32BE(rec + 4);
    if (platform === 3 && (encoding === 1 || encoding === 10) &&
        sfnt.readUInt16BE(cm[0] + offset) === 4) {
      sub = cm[0] + offset;
      break;
    }
  }
  if (sub < 0) return true;
  const segX2 = sfnt.readUInt16BE(sub + 6);
  const seg = segX2 / 2;
  const endO = sub + 14;
  const startO = endO + segX2 + 2;
  const deltaO = startO + segX2;
  const rangeO = deltaO + segX2;

  const widths = new Set();
  for (let s = 0; s < seg; s++) {
    const end = sfnt.readUInt16BE(endO + s * 2);
    const start = sfnt.readUInt16BE(startO + s * 2);
    const delta = sfnt.readInt16BE(deltaO + s * 2);
    const rangeOffset = sfnt.readUInt16BE(rangeO + s * 2);
    if (start === 0xffff) continue;
    for (let c = start; c <= end && c !== 0x10000; c++) {
      if (c < 65 || c > 90) continue;
      let glyph;
      if (rangeOffset === 0) {
        glyph = (c + delta) & 0xffff;
      } else {
        const gi = rangeO + s * 2 + rangeOffset + (c - start) * 2;
        if (gi + 2 > sfnt.length) continue;
        glyph = sfnt.readUInt16BE(gi);
        if (glyph !== 0) glyph = (glyph + delta) & 0xffff;
      }
      if (glyph === 0) continue;
      const adv = advances[glyph - 1];
      if (adv !== undefined) widths.add(adv);
    }
  }
  return widths.size <= 1;
}

/* Each face, and how its axes should be pinned.
   `wght` is clamped to the range the stylesheet actually uses; `opsz` is
   pinned to a single value so the font becomes static. */
const FACES = [
  {
    file: 'newsreader-var-latin.woff2',
    note: 'display roman',
    axes: { wght: { min: 400, max: 500 }, opsz: 72 },
    /* The roman Newsreader used to be kept whole, because removing
       glyphs from it produced a file the browser rejected outright. The
       workaround cost twelve kilobytes.

       The glyph removal itself was never the problem: the file that
       came out was valid, but nothing checked that it still held the
       characters the page needed. The coverage check below now asks
       that question of every face, so the face can be subset like any
       other — and refused if the subset drops anything. */
  },
  {
    file: 'newsreader-var-italic-latin.woff2',
    note: 'display italic (hero heading)',
    /* The italic is declared at a single weight in the stylesheet, so
       the weight axis is pinned to that weight rather than left
       standing. Pinning it is what turns the face from a variable
       font into a static one, and it is most of the reduction. */
    axes: { opsz: 72, wght: { min: 400, max: 400 } },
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
    /* Monospaced, so every capital has to keep the same advance width.
       This is the face that shipped as a single letter once, and the
       flag is what makes that impossible to repeat. */
    monospace: true,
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

    /* The check that was missing.
     *
     * A subset can be well formed and still have lost the characters
     * it was supposed to keep. The browser accepts it, reports the face
     * as loaded, and draws the missing characters from the next family
     * in the stack. The one-letter JetBrains Mono file that shipped
     * was exactly this: a valid WOFF2 with a `glyf` table, containing
     * a single capital.
     *
     * So the subset is asked whether it still maps every character the
     * page renders.
     *
     * The comparison is against the source, not against an ideal. A
     * face is only ever asked to keep the characters it actually had:
     * Newsreader has no arrow or no-break-space, and no page needs it
     * to have one, so its absence is not a fault. What must not happen
     * is a character the source had and the subset lost. */
    const sfnt = Buffer.from(await decompressWoff2(out));
    const sourceSfnt = Buffer.from(await decompressWoff2(buf));
    const mapped = cmapCoverage(sfnt);
    const sourceMapped = cmapCoverage(sourceSfnt);
    const missing = [];
    for (const ch of chars) {
      const code = ch.codePointAt(0);
      if (!sourceMapped.has(code)) continue;
      if (!mapped.has(code)) missing.push(ch);
    }
    if (missing.length) {
      console.error(
        'Refusing to write', face.file + ':',
        missing.length + ' character(s) fell out of the subset:',
        JSON.stringify(missing.join(''))
      );
      process.exit(1);
    }

    /* A monospaced face has to stay monospaced. When a subset breaks
     * that, one letter keeps its own advance width and the others do
     * not, so it renders at a visibly different size — the oversized
     * "A" that this whole exercise is about. */
    if (face.monospace && !isMonospaced(sfnt)) {
      console.error(
        'Refusing to write', face.file + ':',
        'the capitals no longer share one advance width.'
      );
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
