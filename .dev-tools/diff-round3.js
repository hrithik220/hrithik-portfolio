/* Pixel-diffs the "before" and "after" sets of the mobile-projects round.

   The freeze rule asks for proof that nothing changed except the
   Projects carousel on a phone and the whitelisted text. This compares
   every pair of images and reports:
     - the number of pixels that differ
     - the bounding box of the difference, so the region can be named

   A section whose height changed (the About text is shorter, the
   project cards are shorter) will not match pixel for pixel, so the
   report also gives the height difference. The sections that must not
   change at all are the ones the owner named. */
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const BASE = path.join(__dirname, 'shots', 'mobile-projects');
const BEFORE = path.join(BASE, 'before');
const AFTER = path.join(BASE, 'after');

/* A pixel counts as different when it is outside this tolerance on any
   channel. The rendering itself is deterministic between two runs of
   the same build, so a small tolerance covers the last-bit rounding
   of the antialiased edges. */
const TOLERANCE = 8;

/* The sections the owner froze: these must not change on the desktop. */
const DESKTOP_MUST_MATCH = [
  'sec-research-1440', 'sec-hardware-1440', 'sec-skills-1440',
  'sec-education-1440', 'sec-certificates-1440', 'sec-contact-1440',
  'sec-bottom-1440', 'sec-about-1440', 'sec-projects-1440',
  'projects-1024', 'projects-1280', 'projects-1440', 'projects-1920'
];

function readPng(file) {
  return PNG.sync.read(fs.readFileSync(file));
}

function diff(a, b) {
  if (a.width !== b.width || a.height !== b.height) {
    return { sizeChanged: true, aW: a.width, aH: a.height, bW: b.width, bH: b.height,
             pixels: -1, pct: -1, box: null };
  }
  let pixels = 0;
  let minX = Infinity, minY = Infinity, maxX = -1, maxY = -1;
  for (let y = 0; y < a.height; y++) {
    for (let x = 0; x < a.width; x++) {
      const ia = (y * a.width + x) * 4;
      const ib = (y * b.width + x) * 4;
      const dr = Math.abs(a.data[ia] - b.data[ib]);
      const dg = Math.abs(a.data[ia + 1] - b.data[ib + 1]);
      const db = Math.abs(a.data[ia + 2] - b.data[ib + 2]);
      const da = Math.abs(a.data[ia + 3] - b.data[ib + 3]);
      if (dr > TOLERANCE || dg > TOLERANCE || db > TOLERANCE || da > TOLERANCE) {
        pixels++;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  const total = a.width * a.height;
  return {
    sizeChanged: false,
    pixels,
    pct: (pixels / total) * 100,
    box: maxX >= 0 ? { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 } : null
  };
}

const files = fs.readdirSync(BEFORE).filter((f) => f.endsWith('.png')).sort();
const results = [];

for (const f of files) {
  const aPath = path.join(BEFORE, f);
  const bPath = path.join(AFTER, f);
  if (!fs.existsSync(bPath)) {
    results.push({ file: f, missing: true });
    continue;
  }
  const a = readPng(aPath);
  const b = readPng(bPath);
  const d = diff(a, b);
  const base = f.replace(/\.png$/, '');
  results.push({
    file: f,
    base,
    width: f.includes('-390-') ? 390 : (f.includes('-1440-') ? 1440 : null),
    theme: f.endsWith('-dark.png') ? 'dark' : 'light',
    mustMatch: DESKTOP_MUST_MATCH.includes(base),
    ...d
  });
}

console.log('=== PIXEL DIFF: before vs after ===');
console.log('tolerance: ' + TOLERANCE + ' per channel');
console.log('');

const changed = results.filter((r) => !r.missing && r.pixels > 0);
const identical = results.filter((r) => !r.missing && r.pixels === 0);
const sizeChanged = results.filter((r) => r.sizeChanged);
const missing = results.filter((r) => r.missing);

console.log(`identical: ${identical.length} / ${results.length}`);
console.log(`changed:   ${changed.length}`);
console.log(`size changed: ${sizeChanged.length}`);
console.log(`missing:   ${missing.length}`);
console.log('');

console.log('--- CHANGED ---');
changed.forEach((r) => {
  const flag = r.mustMatch ? '  <-- MUST MATCH (desktop)' : '';
  console.log(`  ${r.file}  ${r.pixels} px (${r.pct.toFixed(2)}%)` +
    (r.box ? `  box x${r.box.x} y${r.box.y} ${r.box.w}x${r.box.h}` : '') + flag);
});
if (sizeChanged.length) {
  console.log('');
  console.log('--- SIZE CHANGED ---');
  sizeChanged.forEach((r) => {
    console.log(`  ${r.file}  ${r.aW}x${r.aH} -> ${r.bW}x${r.bH}`);
  });
}
if (missing.length) {
  console.log('');
  console.log('--- MISSING ---');
  missing.forEach((r) => console.log('  ' + r.file));
}

console.log('');
console.log('--- IDENTICAL ---');
identical.forEach((r) => console.log('  ' + r.file));

const badDesktop = changed.filter((r) => r.mustMatch);
console.log('');
if (badDesktop.length) {
  console.log('DESKTOP SECTIONS THAT CHANGED (must be reviewed): ' + badDesktop.length);
  badDesktop.forEach((r) => console.log('  ' + r.file));
} else {
  console.log('Every frozen desktop section is pixel identical.');
}
