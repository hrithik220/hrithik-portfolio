// Reads intrinsic dimensions from a WebP header (VP8, VP8L, VP8X) without a decoder.
// Usage: node .dev-tools/webp-size.js assets/images/projects
const fs = require('fs');
const path = require('path');

function webpSize(buf) {
  if (buf.length < 30) return null;
  const riff = buf.toString('ascii', 0, 4);
  const webp = buf.toString('ascii', 8, 12);
  if (riff !== 'RIFF' || webp !== 'WEBP') return null;

  let offset = 12;
  while (offset + 8 <= buf.length) {
    const fourcc = buf.toString('ascii', offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const data = offset + 8;

    if (fourcc === 'VP8 ') {
      // lossy: 3-byte frame tag, then 0x9d012a sync code, then 14-bit width/height
      if (buf[data + 3] === 0x9d && buf[data + 4] === 0x01 && buf[data + 5] === 0x2a) {
        const w = buf.readUInt16LE(data + 6) & 0x3fff;
        const h = buf.readUInt16LE(data + 8) & 0x3fff;
        return { width: w, height: h, type: 'VP8' };
      }
    } else if (fourcc === 'VP8L') {
      // lossless: 0x2f signature then 14-bit w-1 and 14-bit h-1
      if (buf[data] === 0x2f) {
        const bits = buf.readUInt32LE(data + 1);
        const w = (bits & 0x3fff) + 1;
        const h = ((bits >> 14) & 0x3fff) + 1;
        return { width: w, height: h, type: 'VP8L' };
      }
    } else if (fourcc === 'VP8X') {
      // extended: 24-bit little-endian canvas width-1 and height-1
      const w = (buf[data + 4] | (buf[data + 5] << 8) | (buf[data + 6] << 16)) + 1;
      const h = (buf[data + 7] | (buf[data + 8] << 8) | (buf[data + 9] << 16)) + 1;
      return { width: w, height: h, type: 'VP8X' };
    }
    offset = data + size + (size % 2);
  }
  return null;
}

const target = process.argv[2];
const files = fs
  .readdirSync(target)
  .filter((f) => /\.(webp|png|jpe?g)$/i.test(f))
  .sort();

for (const file of files) {
  const buf = fs.readFileSync(path.join(target, file));
  if (/\.webp$/i.test(file)) {
    const s = webpSize(buf);
    console.log(
      s
        ? `${file.padEnd(44)} ${String(s.width).padStart(5)} x ${String(s.height).padStart(5)}  (${s.type})  bytes=${buf.length}`
        : `${file.padEnd(44)} HEADER-UNKNOWN           bytes=${buf.length}`
    );
  } else {
    // PNG: IHDR at byte 16
    if (buf.toString('ascii', 1, 4) === 'PNG') {
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      console.log(`${file.padEnd(44)} ${String(w).padStart(5)} x ${String(h).padStart(5)}  (PNG)   bytes=${buf.length}`);
    } else {
      console.log(`${file.padEnd(44)} (other)                   bytes=${buf.length}`);
    }
  }
}
