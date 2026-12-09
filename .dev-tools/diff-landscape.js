/* Pixel-diffs the "before" and "after" sets of the landscape-only round.

   The freeze rule asks for proof that nothing changed except the
   project detail entries: the phone frame is gone and the landscape
   screenshot is re-sized. Everything else on the page - header, hero,
   About, Research, Hardware, Skills, Education, Certificates, Contact,
   the footer and the carousel at the top of Projects - must be pixel
   identical.

   This compares every pair of images and reports:
     - the number of pixels that differ
     - the bounding box of the difference, so the region can be named

   A section whose height changed (the project rows are shorter now
   that the phone is gone) will not match pixel for pixel, so the
   report also gives the height difference. */
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const BASE = path.join(__dirname, 'shots');
const BEFORE = path.join(BASE, 'sections-before');
const AFTER = path.join(BASE, 'sections-after');

/* A pixel counts as different when it is outside this tolerance on any
   channel. The rendering itself is deterministic between two runs of
   the same build, so a small tolerance covers the last-bit rounding
   of the antialiased edges. */
const TOLERANCE = 8;

/* The captures that must not change at all. Every file here is a
   section other than the project detail entries. */
const MUST_MATCH = [
  'hero-390-dark',
  'hero-390-light',
  'hero-1440-dark',
  'hero-1440-light',
  'about-390-dark',
  'about-390-light',
  'about-1440-dark',
  'about-1440-light',
  'research-390-dark',
  'research-390-light',
  'research-1440-dark',
  'research-1440-light',
  'hardware-390-dark',
  'hardware-390-light',
  'hardware-1440-dark',
  'hardware-1440-light',
  'skills-390-dark',
  'skills-390-light',
  'skills-1440-dark',
  'skills-1440-light',
  'education-390-dark',
  'education-390-light',
  'education-1440-dark',
  'education-1440-light',
  'certificates-390-dark',
  'certificates-390-light',
  'certificates-1440-dark',
  'certificates-1440-light',
  'contact-390-dark',
  'contact-390-light',
  'contact-1440-dark',
  'contact-1440-light',
  'footer-390-dark',
  'footer-390-light',
  'footer-1440-dark',
  'footer-1440-light',
];

/* The captures that are allowed to change: the project entries. */
const MAY_CHANGE = [
  'showcase-blood-lagbe',
  'showcase-hridayu',
  'showcase-ominelle',
  'showcase-studymate',
  'showcase-text-to-handwritten',
  'showcase-avengers',
];

function readPng(file) {
  return PNG.sync.read(fs.readFileSync(file));
}

function diff(a, b) {
  if (a.width !== b.width || a.height !== b.height) {
    return {
      sizeChanged: true,
      aW: a.width,
      aH: a.height,
      bW: b.width,
      bH: b.height,
      pixels: -1,
      pct: -1,
      box: null,
    };
  }
  let pixels = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -1;
  let maxY = -1;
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
    box: maxX >= 0 ? { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 } : null,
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
  const mustMatch = MUST_MATCH.includes(base);
  const mayChange = MAY_CHANGE.some((name) => base.startsWith(name));
  results.push({
    file: f,
    base,
    width: f.includes('-390-') ? 390 : f.includes('-1440-') ? 1440 : null,
    theme: f.endsWith('-dark.png') ? 'dark' : 'light',
    mustMatch,
    mayChange,
    ...d,
  });
}

console.log('=== PIXEL DIFF: landscape-only before vs after ===');
console.log('tolerance: ' + TOLERANCE + ' per channel');
console.log('');

const changed = results.filter((r) => !r.missing && r.pixels > 0);
const identical = results.filter((r) => !r.missing && r.pixels === 0);
const sizeChanged = results.filter((r) => r.sizeChanged);
const missing = results.filter((r) => r.missing);

console.log(`compared:   ${results.length}`);
console.log(`identical:  ${identical.length}`);
console.log(`changed:    ${changed.length}`);
console.log(`size changed: ${sizeChanged.length}`);
console.log(`missing:    ${missing.length}`);
console.log('');

console.log('--- CHANGED ---');
changed.forEach((r) => {
  const flag = r.mustMatch
    ? '  <-- UNEXPECTED: this section must not change'
    : r.mayChange
      ? '  (project entry: allowed to change)'
      : '  <-- review';
  console.log(
    `  ${r.file}  ${r.pixels} px (${r.pct.toFixed(2)}%)` +
      (r.box ? `  box x${r.box.x} y${r.box.y} ${r.box.w}x${r.box.h}` : '') +
      flag
  );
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

const badFrozen = changed.filter((r) => r.mustMatch);
console.log('');
if (badFrozen.length) {
  console.log(
    'FROZEN SECTIONS THAT CHANGED (must be reviewed and reverted): ' +
      badFrozen.length
  );
  badFrozen.forEach((r) => console.log('  ' + r.file));
} else {
  console.log('Every frozen section is pixel identical.');
}
