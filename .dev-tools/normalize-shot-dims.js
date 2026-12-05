/* Normalise every project screenshot to a canonical intrinsic size so the
 * width/height attributes in index.html always describe the real file.
 *
 *   desktop -> 1600 x 1000  (16:10)
 *   mobile  ->  720 x 1558  (phone portrait)
 *
 * The source bitmaps are upscaled/downscaled to exactly these dimensions,
 * so there is no rounding drift and the declared aspect ratio is exact.
 */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const puppeteer = require('puppeteer');

const SRC = path.resolve(__dirname, '..', 'assets', 'images', 'projects');

const CANON = {
  desktop: { w: 1600, h: 1000, quality: 0.86 },
  mobile: { w: 720, h: 1558, quality: 0.84 }
};

function kindOf(name) {
  if (/-mobile\./.test(name)) return 'mobile';
  return 'desktop';
}

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();

  const files = fs.readdirSync(SRC).filter(f => f.endsWith('.webp')).sort();
  let before = 0;
  let after = 0;

  for (const f of files) {
    const p = path.join(SRC, f);
    const c = CANON[kindOf(f)];
    const srcBytes = fs.statSync(p).size;

    await page.goto(pathToFileURL(p).href);

    const dataUrl = await page.evaluate(async (w, h, q) => {
      const img = document.querySelector('img');
      if (!img) throw new Error('no image element');
      if (!img.complete) await new Promise(r => { img.onload = r; img.onerror = r; });
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      // Cover-fit: fill the target box, cropping the overflow evenly.
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
      return canvas.toDataURL('image/webp', q);
    }, c.w, c.h, c.quality);

    const bytes = Buffer.from(dataUrl.split(',')[1], 'base64');
    fs.writeFileSync(p, bytes);

    before += srcBytes;
    after += bytes.length;
    console.log('  ' + f.padEnd(38) +
      (srcBytes / 1024).toFixed(0).padStart(5) + ' KB -> ' +
      (bytes / 1024).toFixed(0).padStart(5) + ' KB   ' + c.w + 'x' + c.h);
  }

  console.log('');
  console.log('  total: ' + (before / 1024).toFixed(1) + ' KB -> ' + (after / 1024).toFixed(1) + ' KB  (' +
    (((before - after) / before) * 100).toFixed(1) + '% change)');

  await browser.close();
})();
