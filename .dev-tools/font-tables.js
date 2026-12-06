/* Font table inspector.
 *
 * Reads a TTF (or a WOFF2, by decompressing it first) and reports the
 * glyph coverage of the cmap and the advance width of every mapped
 * character. It exists because the browser only tells you that a font
 * "loaded"; it never tells you that the file it loaded contains one
 * glyph instead of a hundred, and a subset like that renders as a page
 * that is mostly right and quietly wrong in one place.
 *
 * Usage:  node .dev-tools/font-tables.js <file.ttf|file.woff2>
 */
const fs = require('fs');
const path = require('path');

async function toSfnt(file) {
  const buf = fs.readFileSync(file);
  if (buf.slice(0, 4).toString('ascii') === 'wOF2') {
    const wawoff2 = require('wawoff2');
    return Buffer.from(await wawoff2.decompress(buf));
  }
  return buf;
}

function tablesOf(sfnt) {
  const numTables = sfnt.readUInt16BE(4);
  const tables = {};
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    const tag = sfnt.slice(rec, rec + 4).toString('latin1');
    tables[tag] = { o: sfnt.readUInt32BE(rec + 8), len: sfnt.readUInt32BE(rec + 12) };
  }
  return tables;
}

/* The cmap format 4 subtable for the Windows Unicode BMP platform. */
function cmapOf(sfnt, tables) {
  const map = new Map();
  const cm = tables['cmap'];
  if (!cm) return map;
  const numSub = sfnt.readUInt16BE(cm.o + 2);
  let sub = -1;
  for (let i = 0; i < numSub; i++) {
    const rec = cm.o + 4 + i * 8;
    const platform = sfnt.readUInt16BE(rec);
    const encoding = sfnt.readUInt16BE(rec + 2);
    const offset = sfnt.readUInt32BE(rec + 4);
    const format = sfnt.readUInt16BE(cm.o + offset);
    if (platform === 3 && (encoding === 1 || encoding === 10) && format === 4) {
      sub = cm.o + offset;
      break;
    }
  }
  if (sub < 0) return map;
  const segX2 = sfnt.readUInt16BE(sub + 6);
  const seg = segX2 / 2;
  const endO = sub + 14;
  const startO = endO + segX2 + 2;
  const deltaO = startO + segX2;
  const rangeO = deltaO + segX2;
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
      if (glyph !== 0) map.set(c, glyph);
    }
  }
  return map;
}

function advancesOf(sfnt, tables) {
  const hhea = tables['hhea'];
  const hmtx = tables['hmtx'];
  if (!hhea || !hmtx) return [];
  const count = sfnt.readUInt16BE(hhea.o + 34);
  const out = [];
  for (let i = 0; i < count; i++) out.push(sfnt.readUInt16BE(hmtx.o + i * 4));
  return out;
}

async function main() {
  const file = process.argv[2];
  if (!file) {
    console.error('Usage: node .dev-tools/font-tables.js <font file>');
    process.exit(1);
  }
  const sfnt = await toSfnt(path.resolve(file));
  const tables = tablesOf(sfnt);
  const map = cmapOf(sfnt, tables);
  const advances = advancesOf(sfnt, tables);
  const upem = tables['head'] ? sfnt.readUInt16BE(tables['head'].o + 18) : 1000;
  const numGlyphs = tables['maxp'] ? sfnt.readUInt16BE(tables['maxp'].o + 4) : 0;

  console.log('file            :', path.basename(file), '(' + fs.statSync(file).size + ' bytes)');
  console.log('sfnt bytes      :', sfnt.length);
  console.log('tables          :', Object.keys(tables).join(' '));
  console.log('unitsPerEm      :', upem);
  console.log('numGlyphs       :', numGlyphs);
  console.log('mapped chars    :', map.size);

  const codes = Array.from(map.keys()).sort((a, b) => a - b);
  console.log('codepoints      :', codes.map((c) => c.toString(16)).join(' '));
  console.log('as text         :', codes.map((c) => String.fromCodePoint(c)).join(''));

  const widthOf = (ch) => {
    const glyph = map.get(ch.codePointAt(0));
    if (glyph === undefined) return null;
    const adv = advances[glyph - 1];
    return adv === undefined ? null : adv;
  };
  const pct = (adv) => ((adv / upem) * 100).toFixed(2);

  console.log('\ncapitals (advance units and % of em):');
  for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    const adv = widthOf(ch);
    console.log('  ' + ch, adv === null ? 'MISSING' : String(adv).padStart(4) + '  ' + pct(adv) + '%');
  }

  const unique = new Set();
  for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    const adv = widthOf(ch);
    if (adv !== null) unique.add(adv);
  }
  console.log('\ndistinct capital advances:', unique.size, unique.size === 1 ? '(monospaced OK)' : '(NOT monospaced)');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
