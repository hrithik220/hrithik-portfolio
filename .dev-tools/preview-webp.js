/* Render a WebP to PNG so it can be eyeballed in an image viewer.
 * Usage: node .dev-tools/preview-webp.js assets/images/profile-720.webp .dev-tools/shots/portrait-preview.png
 */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

(async () => {
  const src = path.resolve(process.argv[2]);
  const out = path.resolve(process.argv[3]);
  const data = fs.readFileSync(src);
  const dataUrl = 'data:image/webp;base64,' + data.toString('base64');

  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const png = await page.evaluate(async (url) => {
    const img = await new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = rej;
      im.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext('2d').drawImage(img, 0, 0);
    return canvas.toDataURL('image/png');
  }, dataUrl);

  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.from(png.split(',')[1], 'base64'));
  await browser.close();
  console.log('wrote ' + out);
})();
