/* Re-compress the existing optimised project screenshots.
 *
 * The original PNG captures were removed after the first conversion, so we
 * decode the current WebP and re-encode it. Decoding a WebP and re-encoding
 * it is lossy twice, so we nudge quality UP while cutting dimensions where
 * the display box is smaller than the stored bitmap.
 *
 * Usage: node recompress-project-shots.js [quality]
 */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const puppeteer = require('puppeteer');

const SRC = path.resolve(__dirname, '..', 'assets', 'images', 'projects');
const QUALITY = Number(process.argv[2]) || 0.86;

/* Display boxes are narrower than the stored bitmap, so the stored width
   can come down without any visible loss on screen. */
const TARGETS = {
  desktop: { width: 1400 },
  mobile: { width: 680 }
};

function kindOf(name) {
  if (/-mobile\./.test(name)) return 'mobile';
  return 'desktop';
}

(async () => {
  const files = fs.readdirSync(SRC).filter(f => f.endsWith('.webp'));
  if (!files.length) {
    console.log('no WebP captures found in ' + SRC);
    return;
  }

  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();

  let before = 0;
  let after = 0;

  for (const file of files) {
    const src = path.join(SRC, file);
    const target = TARGETS[kindOf(file)];
    const srcBytes = fs.statSync(src).size;

    await page.goto(pathToFileURL(src).href);

    const dataUrl = await page.evaluate(async (maxW, q) => {
      const img = document.querySelector('img');
      if (!img) throw new Error('no image element');
      if (!img.complete) await new Promise(r => { img.onload = r; img.onerror = r; });
      const scale = Math.min(1, maxW / img.naturalWidth);
      const w = Math.round(img.naturalWidth * scale);
      const h = Math.round(img.naturalHeight * scale);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);
      return { url: c.toDataURL('image/webp', q), w, h };
    }, target.width, QUALITY);

    const bytes = Buffer.from(dataUrl.url.split(',')[1], 'base64');

    // Only replace when the result is actually smaller.
    if (bytes.length < srcBytes) {
      fs.writeFileSync(src, bytes);
      after += bytes.length;
      console.log('  ' + file.padEnd(38) +
        (srcBytes / 1024).toFixed(0).padStart(5) + ' KB -> ' +
        (bytes / 1024).toFixed(0).padStart(5) + ' KB   ' + dataUrl.w + 'x' + dataUrl.h);
    } else {
      after += srcBytes;
      console.log('  ' + file.padEnd(38) +
        (srcBytes / 1024).toFixed(0).padStart(5) + ' KB ->  keep original (smaller result rejected)');
    }
    before += srcBytes;
  }

  console.log('');
  console.log('  total: ' + (before / 1024).toFixed(1) + ' KB -> ' + (after / 1024).toFixed(1) + ' KB  (' +
    (((before - after) / before) * 100).toFixed(1) + '% smaller)');

  await browser.close();
})();
