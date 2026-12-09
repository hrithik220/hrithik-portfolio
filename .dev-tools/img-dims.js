/* Reports the natural pixel size of every image in a folder, so the
 * sharpness of the rendered screenshots can be judged against the
 * size they are displayed at.
 *
 * Usage: node img-dims.js <folder> [folder ...]
 */
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

/* A WebP file starts with a RIFF header and a VP8 / VP8L / VP8X chunk.
 * The dimensions live in that chunk, so they are read straight from the
 * header rather than through a decoder. */
function webpSize(file) {
  const buf = fs.readFileSync(file);
  if (buf.length < 30) return null;
  const riff = buf.toString('ascii', 0, 4);
  const webp = buf.toString('ascii', 8, 12);
  if (riff !== 'RIFF' || webp !== 'WEBP') return null;

  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8 ') {
    /* Lossy: 14-bit dimensions after the start code. */
    const b = buf.readUInt16LE(26) & 0x3fff;
    const a = buf.readUInt16LE(28) & 0x3fff;
    return { w: a, h: b };
  }
  if (chunk === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === 'VP8X') {
    const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { w, h };
  }
  return null;
}

function pngSize(file) {
  const buf = fs.readFileSync(file);
  if (buf.length < 24) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

const roots = process.argv.slice(2);
if (!roots.length) {
  console.error('give at least one folder');
  process.exit(1);
}

const rows = [];
for (const root of roots) {
  for (const name of fs.readdirSync(root)) {
    const file = path.join(root, name);
    if (!fs.statSync(file).isFile()) continue;
    let size = null;
    if (name.toLowerCase().endsWith('.webp')) size = webpSize(file);
    else if (name.toLowerCase().endsWith('.png')) size = pngSize(file);
    if (!size) continue;
    rows.push({
      name,
      w: size.w,
      h: size.h,
      ratio: (size.w / size.h).toFixed(3),
      kb: Math.round(fs.statSync(file).size / 102.4) / 10,
    });
  }
}

rows.sort((a, b) => a.name.localeCompare(b.name));
console.log('name'.padEnd(34) + 'width'.padStart(7) + 'height'.padStart(8) + 'ratio'.padStart(9) + 'KB'.padStart(8));
for (const r of rows) {
  console.log(
    r.name.padEnd(34) +
      String(r.w).padStart(7) +
      String(r.h).padStart(8) +
      String(r.ratio).padStart(9) +
      String(r.kb).padStart(8)
  );
}
