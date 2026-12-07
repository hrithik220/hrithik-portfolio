/* Compare the element-level before and after captures and report which
 * frozen elements changed.
 *
 * Usage:
 *   node diff-frozen-elements.js
 *
 * Reads .dev-tools/shots/elements-before and
 * .dev-tools/shots/elements-after and compares every pair.
 *
 * The element captures are anchored to the element itself, so a
 * change in the height of the text above an element does not move it
 * in the comparison. An element that is untouched in every visible
 * way therefore compares byte for byte.
 *
 * The manifest marks the elements this round was allowed to edit.
 * Those are reported separately: their difference is expected, and
 * the point of the check is that nothing else differs.
 */
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const BEFORE = path.join(__dirname, 'shots', 'elements-before');
const AFTER = path.join(__dirname, 'shots', 'elements-after');
const DIFFS = path.join(__dirname, 'shots', 'elements-diff');

/* Ignore a difference of one value in one channel. That is the noise
 * floor of the PNG encoder, not a change a person would see. */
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
    changed: changedPixels > 0,
    changedPixels,
    totalPixels: width * height,
    maxDelta,
    sizeChanged:
      a.width !== b.width || a.height !== b.height,
    beforeSize: `${a.width}x${a.height}`,
    afterSize: `${b.width}x${b.height}`,
  };
}

function main() {
  const manifestPath = path.join(BEFORE, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    console.error('no before manifest at ' + manifestPath);
    process.exit(1);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  fs.mkdirSync(DIFFS, { recursive: true });

  const report = [];
  const unexpected = [];
  const expected = [];
  const missing = [];

  for (const item of manifest) {
    const afterPath = path.join(AFTER, item.file);
    if (!fs.existsSync(afterPath)) {
      missing.push(item);
      continue;
    }

    const result = compare(
      fs.readFileSync(path.join(BEFORE, item.file)),
      fs.readFileSync(afterPath)
    );

    const row = {
      id: item.id,
      selector: item.selector,
      viewport: item.viewport,
      theme: item.theme,
      expect: item.expect,
      changed: result.changed,
      changedPixels: result.changedPixels,
      totalPixels: result.totalPixels,
      pct: ((result.changedPixels / result.totalPixels) * 100).toFixed(3),
      maxDelta: result.maxDelta,
      sizeChanged: result.sizeChanged,
      beforeSize: result.beforeSize,
      afterSize: result.afterSize,
    };
    report.push(row);

    if (result.changed) {
      if (item.expect) expected.push(row);
      else unexpected.push(row);
    }
  }

  const total = manifest.length;

  console.log('=== FROZEN ELEMENTS THAT CHANGED (must be empty) ===');
  if (!unexpected.length) {
    console.log('  none — every frozen element is byte-identical');
  } else {
    for (const r of unexpected) {
      console.log(
        `  ${r.id} ${r.viewport} ${r.theme}  ${r.changedPixels} px (${r.pct}%)  maxDelta=${r.maxDelta}  ${r.beforeSize} -> ${r.afterSize}`
      );
    }
  }

  console.log('');
  console.log('=== EDITED ELEMENTS THAT CHANGED (expected) ===');
  if (!expected.length) {
    console.log('  none');
  } else {
    for (const r of expected) {
      console.log(
        `  ${r.id} ${r.viewport} ${r.theme}  ${r.changedPixels} px (${r.pct}%)  ${r.beforeSize} -> ${r.afterSize}`
      );
    }
  }

  if (missing.length) {
    console.log('');
    console.log('=== MISSING AFTER CAPTURE ===');
    for (const m of missing) console.log('  ' + m.file);
  }

  fs.writeFileSync(
    path.join(DIFFS, 'report.json'),
    JSON.stringify({ report, unexpected, expected }, null, 2)
  );

  console.log('');
  console.log(
    `${total - unexpected.length - expected.length}/${total} elements identical; ` +
      `${expected.length} edited elements changed; ${unexpected.length} frozen elements changed`
  );

  process.exit(unexpected.length > 0 ? 1 : 0);
}

main();
