/* Encode the thesis results composite to WebP for the deployed site.
 *
 * The owner supplied a 2112x1445 PNG. The PNG stays in `assets/source/`
 * as the master copy and is never referenced by the page; the deployed
 * asset is the WebP, which is a third of the weight for no visible loss
 * on a figure this size.
 *
 * Encoding goes through the headless Chrome canvas so the machine needs
 * no native image library.
 *
 * Usage: node .dev-tools/make-thesis-webp.js
 */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'assets', 'source', 'thesis-results-landscape.png');
const OUT = path.join(ROOT, 'assets', 'images', 'thesis-results-landscape.webp');

(async () => {
  if (!fs.existsSync(SRC)) {
    console.error('missing source: ' + SRC);
    process.exit(1);
  }

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage();

  const b64 = fs.readFileSync(SRC).toString('base64');
  const result = await page.evaluate(async (url, quality) => {
    const img = await new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => rej(new Error('image failed to decode'));
      im.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0);
    return {
      dataUrl: canvas.toDataURL('image/webp', quality),
      width: canvas.width,
      height: canvas.height
    };
  }, 'data:image/png;base64,' + b64, 0.82);

  const bytes = Buffer.from(result.dataUrl.split(',')[1], 'base64');
  fs.writeFileSync(OUT, bytes);

  const pngSize = fs.statSync(SRC).size;
  console.log(
    'wrote ' + path.basename(OUT) + '  ' +
    result.width + 'x' + result.height + '  ' +
    (bytes.length / 1024).toFixed(1) + ' KB  (png was ' +
    (pngSize / 1024).toFixed(1) + ' KB)'
  );

  await browser.close();
})();
