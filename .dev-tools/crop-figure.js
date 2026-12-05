/* Crop the thesis diagram to its white content and paint the rounded
   corner tips white, so the figure sits flush on the white plate.
   Uses the browser's canvas + WebP encoder, then writes the bytes to disk.

   Usage: node crop-figure.js <source> <out> <x> <y> <w> <h> [quality] [flatten]
*/
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

(async () => {
  const [srcArg, outArg, xArg, yArg, wArg, hArg, qArg, flatArg] = process.argv.slice(2);
  if (!srcArg || !outArg) {
    console.error('usage: node crop-figure.js <source> <out> <x> <y> <w> <h> [quality] [flatten]');
    process.exit(1);
  }
  const src = path.resolve(srcArg);
  const out = path.resolve(outArg);
  const x = parseInt(xArg, 10);
  const y = parseInt(yArg, 10);
  const w = parseInt(wArg, 10);
  const h = parseInt(hArg, 10);
  const quality = qArg ? parseFloat(qArg) : 0.9;
  const flatten = (flatArg === 'true' || flatArg === 'flatten');

  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();

  const rel = path.relative(path.resolve(__dirname, '..'), src).split(path.sep).join('/');
  await page.goto('http://127.0.0.1:8899/' + rel);

  const dataUrl = await page.evaluate(async (cx, cy, cw, ch, q, doFlatten) => {
    const img = document.querySelector('img');
    if (!img) throw new Error('no image element');
    if (!img.complete) await new Promise(r => { img.onload = r; img.onerror = r; });
    if (!img.naturalWidth) throw new Error('image failed to decode');

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    // Paint white first so any flattened dark pixels become white.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cw, ch);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, cx, cy, cw, ch, 0, 0, cw, ch);

    if (doFlatten) {
      // Replace near-black pixels with white. This removes the rounded
      // corner tips and the stray artefact without touching the diagram.
      const data = ctx.getImageData(0, 0, cw, ch);
      const d = data.data;
      let replaced = 0;
      for (let i = 0; i < d.length; i += 4) {
        const lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
        if (lum < 40) {
          d[i] = 255; d[i + 1] = 255; d[i + 2] = 255;
          replaced++;
        }
      }
      ctx.putImageData(data, 0, 0);
      window.__replaced = replaced;
    }

    return canvas.toDataURL('image/webp', q);
  }, x, y, w, h, quality, flatten);

  await browser.close();

  const base64 = dataUrl.split(',')[1];
  const bytes = Buffer.from(base64, 'base64');
  fs.writeFileSync(out, bytes);
  console.log('wrote ' + out + '  ' + w + 'x' + h + '  ' + bytes.length + ' bytes' +
    (flatten ? '  (flattened)' : ''));
})();
