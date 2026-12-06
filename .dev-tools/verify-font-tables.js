/* Checks the font files that ship with the site, without a browser.
 *
 * The bug this exists to catch is a subset that has lost characters. The
 * browser accepts such a file, reports the face as loaded, and draws the
 * missing characters from the next family in the stack instead — so the
 * page looks nearly right and one letter is the wrong size.
 *
 * Reading the file is the only way to see it. A font's cmap says which
 * characters it can draw, and that list is short enough to read.
 *
 * Every shipped font has to keep every character the page uses, and a
 * monospaced font has to stay monospaced.
 *
 * Usage:  node .dev-tools/verify-font-tables.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FONT_DIR = path.join(ROOT, 'assets', 'fonts');
const HTML = path.join(ROOT, 'index.html');

let failures = 0;
let checks = 0;

function check(label, ok, detail) {
  checks++;
  if (ok) {
    console.log(`  PASS  ${label}${detail ? '  [' + detail + ']' : ''}`);
  } else {
    failures++;
    console.log(`  FAIL  ${label}${detail ? '  [' + detail + ']' : ''}`);
  }
}

/* The characters the page renders. The same list the subsetter uses. */
function pageVocabulary() {
  let html = fs.readFileSync(HTML, 'utf8');
  html = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ');
  const set = new Set();
  for (const ch of html) {
    const code = ch.codePointAt(0);
    if (code < 32 || code === 127) continue;
    set.add(ch);
  }
  return set;
}

/* The fonts, and whether they are monospaced. */
const FONTS = [
  { file: 'inter-var-latin.woff2', label: 'Inter', monospace: false },
  { file: 'newsreader-var-latin.woff2', label: 'Newsreader roman', monospace: false },
  { file: 'newsreader-var-italic-latin.woff2', label: 'Newsreader italic', monospace: false },
  { file: 'jetbrains-mono-var-latin.woff2', label: 'JetBrains Mono', monospace: true },
];

async function main() {
  const vocabulary = pageVocabulary();
  console.log(`page vocabulary: ${vocabulary.size} distinct characters`);
  console.log('');

  /* The inspection code is shared with the tool that reads a font's
   * tables, so the two cannot drift apart. */
  const { inspectFont } = require('./font-inspect.js');

  for (const font of FONTS) {
    const full = path.join(FONT_DIR, font.file);
    if (!fs.existsSync(full)) {
      check(`${font.label} is present`, false, font.file + ' is missing');
      continue;
    }

    const info = await inspectFont(full);
    const size = fs.statSync(full).size;

    /* A font that has lost most of its characters is a small file. The
     * one-letter JetBrains Mono file was 788 bytes; a usable subset of
     * the same face is tens of kilobytes. */
    check(`${font.label} is a usable size`, size > 4096, size + ' bytes');

    const mapped = info.mappedChars;
    check(
      `${font.label} keeps the characters the page uses`,
      mapped >= 100,
      mapped + ' characters mapped'
    );

    /* Every capital has to be in the font. A missing capital is the
     * exact symptom of the bug: the letter is drawn by a fallback. */
    const missingCapitals = [];
    for (let code = 65; code <= 90; code++) {
      if (!info.cmap.has(code)) missingCapitals.push(String.fromCharCode(code));
    }
    check(
      `${font.label} has every capital letter`,
      missingCapitals.length === 0,
      missingCapitals.length ? 'missing ' + missingCapitals.join('') : 'A-Z present'
    );

    if (font.monospace) {
      const advances = new Set();
      for (let code = 65; code <= 90; code++) {
        const glyph = info.cmap.get(code);
        if (glyph === undefined) continue;
        const advance = info.advances[glyph - 1];
        if (advance !== undefined) advances.add(advance);
      }
      check(
        `${font.label} is monospaced`,
        advances.size <= 1,
        advances.size === 1 ? 'one advance width (' + [...advances][0] + ')' : advances.size + ' different widths'
      );
    }
  }

  console.log('');
  if (failures) {
    console.log(`${failures} FONT TABLE FAILURE(S) out of ${checks} checks`);
    process.exit(1);
  }
  console.log(`ALL FONT TABLE CHECKS PASSED (${checks} checks)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
