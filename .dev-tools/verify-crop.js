/* Verify a cropped image: report its decoded dimensions and scan for any
   remaining black pillars along the edges. Optionally writes a PNG copy
   for visual inspection.
   Usage: node verify-crop.js <file> [pngOut]
*/
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');
const { launchBrowser, closeBrowser } = require('./browser');

(async () => {
  const [fileArg, pngArg] = process.argv.slice(2);
  const abs = path.resolve(fileArg);
  const rel = path.relative(path.resolve(__dirname, '..'), abs).split(path.sep).join('/');
  const url = 'http://127.0.0.1:8899/' + rel;

  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.goto(url);

  const out = await page.evaluate(async () => {
    const img = document.querySelector('img');
    if (!img) throw new Error('no image');
    if (!img.complete) await new Promise(r => { img.onload = r; img.onerror = r; });
    const W = img.naturalWidth, H = img.naturalHeight;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);

    // Scan the mid row and mid column for fully-black runs at the edges.
    function scanRow(y) {
      const d = ctx.getImageData(0, y, W, 1).data;
      let first = null, last = null;
      for (let x = 0; x < W; x++) {
        if (d[x*4] + d[x*4+1] + d[x*4+2] > 90) { if (first === null) first = x; last = x; }
      }
      return { first, last };
    }
    const r = scanRow(Math.floor(H / 2));
    const png = c.toDataURL('image/png');
    return {
      W, H,
      midRow: r,
      leftGap: r.first,
      rightGap: W - r.last,
      png
    };
  });

  await browser.close();

  console.log('file:', path.basename(abs));
  console.log('decoded dimensions:', out.W + 'x' + out.H);
  console.log('mid-row bright span:', out.midRow.first, '->', out.midRow.last);
  console.log('left black gap:', out.leftGap, 'px');
  console.log('right black gap:', out.rightGap, 'px');

  if (pngArg) {
    fs.writeFileSync(path.resolve(pngArg), Buffer.from(out.png.split(',')[1], 'base64'));
    console.log('png written:', pngArg);
  }
})();
