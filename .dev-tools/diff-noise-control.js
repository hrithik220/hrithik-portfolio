/* Pixel-diffs two capture sets that were taken from the same build.
 *
 * This is the control for the landscape-only round. Two runs of the
 * same page never render pixel for pixel, because the page animates:
 * the starfield canvas, the halo and the reveal transitions all move
 * between runs.
 *
 * Diffing the after set against this control set shows how much of
 * the before/after difference is just the page moving, and how much is
 * a real change. A section that differs here as much as it differs
 * from the before set is noise. */
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const BASE = path.join(__dirname, 'shots');

const SETS = [
  { a: 'sections-before', b: 'sections-after', label: 'before vs after' },
  { a: 'sections-after', b: 'sections-control', label: 'after vs control' },
];

const TOLERANCE = 8;

function readPng(file) {
  return PNG.sync.read(fs.readFileSync(file));
}

function diff(a, b) {
  if (a.width !== b.width || a.height !== b.height) {
    return { sizeChanged: true, aH: a.height, bH: b.height, pixels: -1, pct: -1 };
  }
  let pixels = 0;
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
      }
    }
  }
  return {
    sizeChanged: false,
    pixels,
    pct: (pixels / (a.width * a.height)) * 100,
  };
}

const byBase = new Map();
for (const set of SETS) {
  const dir = path.join(BASE, set.a);
  const out = new Map();
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.png')).sort()) {
    const other = path.join(BASE, set.b, f);
    if (!fs.existsSync(other)) continue;
    const d = diff(readPng(path.join(dir, f)), readPng(other));
    out.set(f, d);
  }
  byBase.set(set.label, out);
}

const beforeAfter = byBase.get('before vs after');
const afterControl = byBase.get('after vs control');

console.log('=== BEFORE vs AFTER  vs  AFTER vs CONTROL (same build) ===');
console.log('');
console.log('A section that differs from the before set by about as much');
console.log('as it differs from the control set has only moved, not changed.');
console.log('');

const rows = [];
for (const [file, ba] of beforeAfter) {
  const ac = afterControl.get(file) || { pixels: -1, pct: -1, sizeChanged: false };
  rows.push({
    file,
    ba: ba.pixels,
    baPct: ba.pct,
    ac: ac.pixels,
    acPct: ac.pct,
    sizeChanged: ba.sizeChanged || ac.sizeChanged,
    baSize: ba.sizeChanged ? `${ba.aH} -> ${ba.bH}` : '',
    acSize: ac.sizeChanged ? `${ac.aH} -> ${ac.bH}` : '',
  });
}

console.log(
  'file'.padEnd(38) +
    'before/after'.padStart(14) +
    'after/control'.padStart(15) +
    '  verdict'
);
console.log('-'.repeat(90));
rows.forEach((r) => {
  let verdict;
  if (r.ba === 0 && r.ac === 0) verdict = 'identical';
  else if (r.ba === -1 && r.ac === -1) verdict = 'size changed in both';
  else if (r.ba === -1) verdict = 'SIZE CHANGED (real)';
  else if (r.ac === -1) verdict = 'size changed in control only';
  else if (r.ba > r.ac * 3 && r.ba - r.ac > 500) verdict = 'REAL CHANGE';
  else verdict = 'movement only';
  console.log(
    r.file.padEnd(38) +
      `${r.baPct.toFixed(2)}%`.padStart(14) +
      `${r.acPct.toFixed(2)}%`.padStart(15) +
      '  ' + verdict
  );
});

const realChanges = rows.filter(
  (r) => !(r.ba === -1 && r.ac === -1) && r.ba > r.ac * 3 && r.ba - r.ac > 500
);
console.log('');
console.log('Sections with a real change: ' + realChanges.length);
realChanges.forEach((r) => console.log('  ' + r.file));
