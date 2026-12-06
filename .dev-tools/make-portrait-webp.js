/* Convert the hero portrait to WebP using the headless Chrome canvas.
 *
 * The portrait is the Largest Contentful Paint element on the hero, so
 * its weight is the one that decides the LCP on a slow connection. The
 * JPEG source is 115 KB at 720px wide; WebP at the same size is roughly
 * a third of that.
 *
 * The browser already draws the image, so re-encoding it through a
 * canvas loses nothing that matters visually and needs no native
 * image library on the machine.
 *
 * Usage: node .dev-tools/make-portrait-webp.js
 */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

const ROOT = path.resolve(__dirname, '..');
const IMG = path.join(ROOT, 'assets', 'images');

/* The portrait sizes already in the markup. Both are kept so the
   `srcset` can offer the smaller one to a phone. */
const TARGETS = [
  { src: 'profile-720.jpg',  out: 'profile-720.webp',  quality: 0.68 },
  { src: 'profile-1080.jpg', out: 'profile-1080.webp', quality: 0.68 }
];

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();

  for (const t of TARGETS) {
    const from = path.join(IMG, t.src);
    if (!fs.existsSync(from)) {
      console.log('skip (missing): ' + t.src);
      continue;
    }
    const data = fs.readFileSync(from);
    const dataUrl = 'data:image/jpeg;base64,' + data.toString('base64');

    const outDataUrl = await page.evaluate(async (url, quality) => {
      const img = await new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = rej;
        im.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0);
      return canvas.toDataURL('image/webp', quality);
    }, dataUrl, t.quality);

    const out = path.join(IMG, t.out);
    const bytes = Buffer.from(outDataUrl.split(',')[1], 'base64');
    fs.writeFileSync(out, bytes);
    const saved = Math.round((1 - bytes.length / data.length) * 100);
    console.log(
      'wrote ' + t.out + '  ' +
      (bytes.length / 1024).toFixed(1) + ' KB  (was ' +
      (data.length / 1024).toFixed(1) + ' KB, -' + saved + '%)'
    );
  }

  await browser.close();
})();
