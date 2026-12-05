/* Check whether every project screenshot actually decodes in Chrome.
 * A file can be a structurally valid RIFF/WebP container and still fail
 * to decode if the encoder wrote an inconsistent VP8X header.
 */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const puppeteer = require('puppeteer');

const PROJ = path.resolve(__dirname, '..', 'assets', 'images', 'projects');

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();

  const files = fs.readdirSync(PROJ).filter(f => f.endsWith('.webp')).sort();
  let bad = 0;

  for (const f of files) {
    await page.goto(pathToFileURL(path.join(PROJ, f)).href);
    const r = await page.evaluate(async () => {
      const img = document.querySelector('img');
      if (!img) return { ok: false, reason: 'no img element' };
      if (img.complete && img.naturalWidth > 0) {
        return { ok: true, w: img.naturalWidth, h: img.naturalHeight };
      }
      // Force a decode attempt.
      const ok = await new Promise((resolve) => {
        const probe = new Image();
        probe.onload = () => resolve(probe.naturalWidth > 0);
        probe.onerror = () => resolve(false);
        probe.src = img.src;
      });
      return { ok, w: img.naturalWidth, h: img.naturalHeight };
    });

    const status = r.ok ? 'OK  ' : 'FAIL';
    if (!r.ok) bad++;
    console.log('  ' + status + ' ' + f.padEnd(38) + (r.w ? r.w + 'x' + r.h : '(decode failed)'));
  }

  console.log('');
  console.log('  ' + (files.length - bad) + '/' + files.length + ' decode cleanly' +
    (bad ? '  -- ' + bad + ' FAILED' : ''));

  await browser.close();
  if (bad) process.exit(1);
})();
