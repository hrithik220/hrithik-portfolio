/* Reads the tables out of a font file.
 *
 * A font file says which characters it can draw, in its `cmap` table,
 * and how wide each of those characters is, in its `hmtx` table. Both
 * are short enough to read by hand, and reading them is the only way to
 * know that a web font is intact.
 *
 * The browser will not tell you. It reports a broken subset as loaded
 * and draws the missing characters from the next family in the stack,
 * which is how a single capital "A" ended up on the page at a
 * different size from every other letter around it.
 *
 * The tables are read from the file directly, so this works on a WOFF2
 * as well as on a TTF: a WOFF2 is decompressed first.
 */
const fs = require('fs');

/* Decompresses a WOFF2 buffer back into the SFNT it wraps. */
async function toSfnt(file) {
  const buf = fs.readFileSync(file);
  if (buf.slice(0, 4).toString('ascii') === 'wOF2') {
    const wawoff2 = require('wawoff2');
    return Buffer.from(await wawoff2.decompress(buf));
  }
  return buf;
}

/* The table directory: the tag, offset and length of every table. */
function tablesOf(sfnt) {
  const numTables = sfnt.readUInt16BE(4);
  const tables = {};
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    if (rec + 16 > sfnt.length) break;
    const tag = sfnt.slice(rec, rec + 4).toString('latin1');
    tables[tag] = { o: sfnt.readUInt32BE(rec + 8), len: sfnt.readUInt32BE(rec + 12) };
  }
  return tables;
}

/* The character-to-glyph map, from the Windows Unicode BMP subtable.
 *
 * The result is a Map from code point to glyph id. */
function cmapOf(sfnt, tables) {
  const map = new Map();
  const cm = tables['cmap'];
  if (!cm) return map;

  const numSubtables = sfnt.readUInt16BE(cm.o + 2);
  let sub = -1;
  for (let i = 0; i < numSubtables; i++) {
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

/* The advance width of every glyph that has one. */
function advancesOf(sfnt, tables) {
  const hhea = tables['hhea'];
  const hmtx = tables['hmtx'];
  if (!hhea || !hmtx) return [];
  const count = sfnt.readUInt16BE(hhea.o + 34);
  const advances = [];
  for (let i = 0; i < count; i++) {
    if (hmtx.o + i * 4 + 2 > sfnt.length) break;
    advances.push(sfnt.readUInt16BE(hmtx.o + i * 4));
  }
  return advances;
}

/* Everything worth knowing about a font file. */
async function inspectFont(file) {
  const sfnt = await toSfnt(file);
  const tables = tablesOf(sfnt);
  const cmap = cmapOf(sfnt, tables);
  const advances = advancesOf(sfnt, tables);
  return {
    sfnt,
    tables: Object.keys(tables),
    cmap,
    advances,
    mappedChars: cmap.size,
    unitsPerEm: tables['head'] ? sfnt.readUInt16BE(tables['head'].o + 18) : 1000,
    numGlyphs: tables['maxp'] ? sfnt.readUInt16BE(tables['maxp'].o + 4) : 0,
  };
}

module.exports = { inspectFont, toSfnt, tablesOf, cmapOf, advancesOf };
