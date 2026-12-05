/* Render any image as a PNG so it can be previewed directly.
 * Usage: node preview-image.js <image> <out.png> [maxWidth]
 */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const puppeteer = require('puppeteer');

(async () => {
  const [srcArg, outArg, maxWArg] = process.argv.slice(2);
  const src = path.resolve(srcArg);
  const out = path.resolve(outArg);
  const maxW = maxWArg ? parseInt(maxWArg, 10) : 1100;

  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.goto(pathToFileURL(src).href);

  const dataUrl = await page.evaluate(async (mw) => {
    const img = document.querySelector('img');
    if (!img.complete) await new Promise(r => { img.onload = r; img.onerror = r; });
    const scale = Math.min(1, mw / img.naturalWidth);
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    return c.toDataURL('image/png');
  }, maxW);

  await browser.close();
  fs.writeFileSync(out, Buffer.from(dataUrl.split(',')[1], 'base64'));
  console.log('wrote ' + out);
})();
