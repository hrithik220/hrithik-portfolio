/* Reads the capital glyph outlines out of a font file and reports their
 * bounding boxes.
 *
 * This is the ground truth for the height of a capital. The `glyf` table
 * gives the outline of every glyph, and the box that outline occupies is
 * the glyph's own height, with no browser layout and no pixel rounding
 * involved.
 *
 * It is what settles the question of whether a capital is genuinely
 * taller than its neighbours, or whether the difference is the
 * typeface's own design.
 *
 * Usage: node .dev-tools/glyph-boxes.js <font file> [letters]
 */
const path = require('path');
const { toSfnt, tablesOf, cmapOf } = require('./font-inspect');

/* The bounding box of a glyph, from the `glyf` table.
 *
 * A glyph may be a simple outline or a composite one — a composite
 * glyph is a set of other glyphs placed at offsets. The instanced and
 * variable fonts are built from composites, so the components have to
 * be resolved to get the real box. */
function glyphBox(sfnt, tables, glyphId, depth = 0) {
  const glyf = tables['glyf'];
  const loca = tables['loca'];
  const head = tables['head'];
  if (!glyf || !loca || !head) return null;
  if (depth > 5) return null;

  const indexToLocFormat = sfnt.readInt16BE(head.o + 50);
  const offset = indexToLocFormat === 0
    ? sfnt.readUInt16BE(loca.o + glyphId * 2) * 2
    : sfnt.readUInt32BE(loca.o + glyphId * 4);

  if (offset + 10 > sfnt.length) return null;

  const numberOfContours = sfnt.readInt16BE(glyf.o + offset);

  if (numberOfContours >= 0) {
    const xMin = sfnt.readInt16BE(glyf.o + offset + 2);
    const yMin = sfnt.readInt16BE(glyf.o + offset + 4);
    const xMax = sfnt.readInt16BE(glyf.o + offset + 6);
    const yMax = sfnt.readInt16BE(glyf.o + offset + 8);
    return { xMin, yMin, xMax, yMax, height: yMax - yMin };
  }

  /* A composite glyph: walk its components and take the union of
   * their boxes, each shifted by the component's offset. */
  let xMin = Infinity;
  let yMin = Infinity;
  let xMax = -Infinity;
  let yMax = -Infinity;

  let p = glyf.o + offset + 10;
  for (;;) {
    const flags = sfnt.readUInt16BE(p);
    const glyphIndex = sfnt.readUInt16BE(p + 2);
    p += 4;

    let dx;
    let dy;
    if (flags & 1) {
      /* ARG_1_AND_2_ARE_WORDS */
      dx = sfnt.readInt16BE(p);
      dy = sfnt.readInt16BE(p + 2);
      p += 4;
    } else {
      dx = sfnt.readInt8(p);
      dy = sfnt.readInt8(p + 1);
      p += 2;
    }

    /* The scale, if the component is scaled. */
    if (flags & 8) {
      p += 2;                       /* F2DOT14 */
    } else if (flags & 0x40) {
      p += 4;                       /* two F2DOT14 */
    } else if (flags & 0x80) {
      p += 8;                       /* a 2x2 matrix */
    }

    const sub = glyphBox(sfnt, tables, glyphIndex, depth + 1);
    if (sub) {
      if (sub.xMin + dx < xMin) xMin = sub.xMin + dx;
      if (sub.yMin + dy < yMin) yMin = sub.yMin + dy;
      if (sub.xMax + dx > xMax) xMax = sub.xMax + dx;
      if (sub.yMax + dy > yMax) yMax = sub.yMax + dy;
    }

    if (!(flags & 0x20)) break;     /* MORE_COMPONENTS */
  }

  if (xMin === Infinity) return null;
  return { xMin, yMin, xMax, yMax, height: yMax - yMin };
}

async function main() {
  const file = process.argv[2];
  const letters = (process.argv[3] || 'ABCDEFGHIJKLMNOPQRSTUVWXYZ').toUpperCase();

  if (!file) {
    console.error('usage: node .dev-tools/glyph-boxes.js <font file> [letters]');
    process.exit(1);
  }

  const sfnt = await toSfnt(file);
  const tables = tablesOf(sfnt);
  const cmap = cmapOf(sfnt, tables);
  const unitsPerEm = tables['head'] ? sfnt.readUInt16BE(tables['head'].o + 18) : 1000;

  console.log('\n=== ' + path.basename(file) + ' ===');
  console.log('  units per em: ' + unitsPerEm + '\n');
  console.log('  letter   yMin   yMax   height   % of em   note');

  const boxes = [];
  for (const ch of letters) {
    const gid = cmap.get(ch.codePointAt(0));
    if (gid === undefined) {
      console.log('    ' + ch + '   (not in the file)');
      continue;
    }
    const box = glyphBox(sfnt, tables, gid);
    if (!box) {
      console.log('    ' + ch + '   (no simple outline)');
      continue;
    }
    boxes.push({ ch, ...box });
    console.log('    ' + ch + '   ' + String(box.yMin).padStart(5) +
      '  ' + String(box.yMax).padStart(5) + '  ' + String(box.height).padStart(5) +
      '   ' + (Math.round((box.height / unitsPerEm) * 1000) / 10) + '%');
  }

  /* The flat capitals, and the round ones. */
  const ROUND = 'BCGOPRSU';
  const TAILED = 'JQ';
  const flat = boxes.filter((b) => !ROUND.includes(b.ch) && !TAILED.includes(b.ch));
  const round = boxes.filter((b) => ROUND.includes(b.ch));

  if (flat.length) {
    const heights = flat.map((b) => b.height);
    const min = Math.min(...heights);
    const max = Math.max(...heights);
    console.log('\n  flat capitals: heights ' + min + '..' + max +
      '  spread ' + Math.round(((max - min) / min) * 10000) / 100 + '%');
    for (const b of flat) {
      if (b.height !== min) {
        console.log('    ' + b.ch + ' is ' + (b.height - min) + ' units taller than the others');
      }
    }
  }
  if (flat.length && round.length) {
    const band = (Math.max(...round.map((b) => b.height)) - Math.min(...flat.map((b) => b.height))) /
      Math.min(...flat.map((b) => b.height));
    console.log('  round capitals overshoot the flat ones by ' +
      Math.round(band * 10000) / 100 + '%');
  }
  console.log('');
}

main().catch((e) => { console.error(e); process.exit(1); });
