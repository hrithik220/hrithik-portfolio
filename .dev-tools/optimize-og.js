/* Re-encode the social card to a smaller PNG at the same dimensions.
   Social platforms fetch og:image separately from the page, so this does
   not affect page performance — it only reduces the card's own weight.
   Usage: node optimize-og.js <src> <out> [maxWidth]
*/
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

(async () => {
  const [srcArg, outArg, maxWArg] = process.argv.slice(2);
  const src = path.resolve(srcArg);
  const out = path.resolve(outArg);
  const maxW = maxWArg ? parseInt(maxWArg, 10) : 1200;

  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const rel = path.relative(path.resolve(__dirname, '..'), src).split(path.sep).join('/');
  await page.goto('http://127.0.0.1:8899/' + rel);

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
    return { png: c.toDataURL('image/png'), w, h };
  }, maxW);

  await browser.close();
  const before = fs.statSync(src).size;
  const bytes = Buffer.from(dataUrl.png.split(',')[1], 'base64');
  fs.writeFileSync(out, bytes);
  console.log(path.basename(src) + ': ' + before + ' B -> ' + path.basename(out) +
    ': ' + bytes.length + ' B  (' + dataUrl.w + 'x' + dataUrl.h + ')');
})();
