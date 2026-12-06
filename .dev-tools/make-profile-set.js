/* Generate the deployed portrait set from the owner's new photo.
 *
 * The portrait is the Largest Contentful Paint element on the hero, so its
 * weight decides the LCP on a slow connection. It is encoded to WebP at
 * three widths and served through a `srcset`, so a phone downloads the
 * 480px file and only a large display downloads the 1200px one.
 *
 * Encoding goes through the headless Chrome canvas rather than a native
 * image library, so the machine needs nothing installed beyond the
 * project's own dev dependency.
 *
 * The crop is a portrait 4:5 with the face in the upper third. The owner
 * is framed from the chest up, so the face sits high in the frame; the
 * crop takes the region that keeps the head whole with comfortable
 * headroom above it, and the focal point is expressed as `object-position`
 * on the element so a narrower crop on a phone never crops the face off.
 *
 * Usage: node .dev-tools/make-profile-set.js
 */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'assets', 'source', 'profile-new.png');
const OUT = path.join(ROOT, 'assets', 'images');

/* The three deployed widths, with the quality the owner asked for. */
const TARGETS = [
  { width: 480, out: 'profile-480.webp', quality: 0.82 },
  { width: 800, out: 'profile-800.webp', quality: 0.82 },
  { width: 1200, out: 'profile-1200.webp', quality: 0.82 }
];

/* The source is 1200x1500 (4:5). The crop keeps that ratio at every
   width, so the face keeps the same relative position at all sizes and
   the `object-position` value in the stylesheet stays valid. */
const ASPECT = 4 / 5;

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

  const data = fs.readFileSync(SRC);
  const dataUrl = 'data:image/png;base64,' + data.toString('base64');

  for (const t of TARGETS) {
    const outDataUrl = await page.evaluate(async (url, width, aspect, quality) => {
      const img = await new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = () => rej(new Error('image failed to decode'));
        im.src = url;
      });

      const sw = img.naturalWidth;
      const sh = img.naturalHeight;

      /* The crop window: the full width of the source, and the height
         that gives the 4:5 ratio, taken from the top so the head is
         never cut. The source is already 4:5, so this is a no-op for the
         original, but it keeps the pipeline correct if the owner
         supplies a different shape next time. */
      let cropW = sw;
      let cropH = Math.round(sw / aspect);
      if (cropH > sh) {
        cropH = sh;
        cropW = Math.round(sh * aspect);
      }
      const cropX = Math.round((sw - cropW) / 2);
      const cropY = 0;

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = Math.round(width / aspect);
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/webp', quality);
    }, dataUrl, t.width, ASPECT, t.quality);

    const bytes = Buffer.from(outDataUrl.split(',')[1], 'base64');
    const dest = path.join(OUT, t.out);
    fs.writeFileSync(dest, bytes);

    const height = Math.round(t.width / ASPECT);
    console.log(
      'wrote ' + t.out + '  ' + t.width + 'x' + height + '  ' +
      (bytes.length / 1024).toFixed(1) + ' KB'
    );
  }

  await browser.close();
})();
