/* Convert the captured project screenshots to optimised WebP.
 *
 * Each source PNG is re-encoded through the browser's canvas at a bounded
 * width, which keeps the file small enough to lazy-load without hurting
 * the legibility of the interface shown.
 *
 * Usage: node optimize-project-shots.js
 */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const puppeteer = require('puppeteer');

const SRC = path.resolve(__dirname, '..', 'assets', 'images', 'projects');

/* Desktop frames are shown across a wide showcase area; 1600px keeps the
   interface readable at full width. Mobile frames are shown in a phone
   mock-up, so a narrower render is plenty. */
const TARGETS = {
  desktop: { width: 1600, quality: 0.82 },
  mobile:  { width: 720,  quality: 0.80 }
};

function kindOf(name) {
  if (/-mobile\./.test(name)) return 'mobile';
  return 'desktop';
}

(async () => {
  const files = fs.readdirSync(SRC).filter(f => f.endsWith('.png'));
  if (!files.length) {
    console.log('no PNG captures found in ' + SRC);
    return;
  }

  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();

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
    }, target.width, target.quality);

    const outName = file.replace(/\.png$/, '.webp');
    const outPath = path.join(SRC, outName);
    const bytes = Buffer.from(dataUrl.url.split(',')[1], 'base64');
    fs.writeFileSync(outPath, bytes);

    console.log('  ' + outName.padEnd(38) +
      (srcBytes / 1024).toFixed(0).padStart(6) + ' KB -> ' +
      (bytes / 1024).toFixed(0).padStart(5) + ' KB   ' +
      dataUrl.w + 'x' + dataUrl.h);
  }

  await browser.close();
})();
