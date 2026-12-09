/* Compares two aligned element capture sets and reports which elements
 * differ.
 *
 * Usage: node diff-aligned-elements.js <beforeDir> <afterDir>
 */
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const BEFORE = path.resolve(__dirname, 'shots', process.argv[2] || 'elements-aligned-before');
const AFTER = path.resolve(__dirname, 'shots', process.argv[3] || 'elements-aligned-after');

/* One value in one channel is the noise floor of the PNG encoder. */
const CHANNEL_TOLERANCE = 1;

function compare(aBuf, bBuf) {
  const a = PNG.sync.read(aBuf);
  const b = PNG.sync.read(bBuf);
  const width = Math.min(a.width, b.width);
  const height = Math.min(a.height, b.height);

  let changedPixels = 0;
  let maxDelta = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * a.width + x) << 2;
      const j = (y * b.width + x) << 2;
      const delta = Math.max(
        Math.abs(a.data[i] - b.data[j]),
        Math.abs(a.data[i + 1] - b.data[j + 1]),
        Math.abs(a.data[i + 2] - b.data[j + 2])
      );
      if (delta > maxDelta) maxDelta = delta;
      if (delta > CHANNEL_TOLERANCE) changedPixels++;
    }
  }
  return {
    changedPixels,
    totalPixels: width * height,
    maxDelta,
    sizeChanged: a.width !== b.width || a.height !== b.height,
    beforeSize: `${a.width}x${a.height}`,
    afterSize: `${b.width}x${b.height}`,
  };
}

function main() {
  const manifestPath = path.join(BEFORE, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    console.error('no manifest at ' + manifestPath);
    process.exit(1);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  const rows = [];
  const missing = [];
  for (const item of manifest) {
    const afterPath = path.join(AFTER, item.file);
    if (!fs.existsSync(afterPath)) {
      missing.push(item);
      continue;
    }
    const r = compare(
      fs.readFileSync(path.join(BEFORE, item.file)),
      fs.readFileSync(afterPath)
    );
    rows.push({
      id: item.id,
      viewport: item.viewport,
      theme: item.theme,
      file: item.file,
      changed: r.changedPixels > 0 || r.sizeChanged,
      pct: ((r.changedPixels / r.totalPixels) * 100).toFixed(3),
      maxDelta: r.maxDelta,
      sizeChanged: r.sizeChanged,
      beforeSize: r.beforeSize,
      afterSize: r.afterSize,
    });
  }

  const changed = rows.filter((r) => r.changed);
  const identical = rows.filter((r) => !r.changed);

  console.log('=== ALIGNED ELEMENT DIFF: ' + path.basename(BEFORE) + ' vs ' + path.basename(AFTER) + ' ===');
  console.log('');
  console.log('IDENTICAL (byte for byte): ' + identical.length + ' / ' + rows.length);
  console.log('');
  console.log('DIFFERENT: ' + changed.length);
  for (const r of changed) {
    console.log(
      `  ${r.id} ${r.viewport} ${r.theme}  ${r.pct}%  maxDelta=${r.maxDelta}` +
        (r.sizeChanged ? `  SIZE ${r.beforeSize} -> ${r.afterSize}` : '')
    );
  }
  if (missing.length) {
    console.log('');
    console.log('MISSING IN AFTER: ' + missing.length);
    for (const m of missing) console.log('  ' + m.file);
  }

  fs.writeFileSync(
    path.join(path.dirname(BEFORE), 'aligned-diff-report.json'),
    JSON.stringify({ rows, changed, identical }, null, 2)
  );

  console.log('');
  console.log(identical.length + ' of ' + rows.length + ' elements are byte-identical');
  process.exit(changed.length > 0 ? 1 : 0);
}

main();
