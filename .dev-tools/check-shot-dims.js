/* Report the true intrinsic dimensions of every project screenshot and the
 * aspect ratio the markup currently declares, so they can be reconciled.
 */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const puppeteer = require('puppeteer');

const ROOT = path.resolve(__dirname, '..');
const PROJ = path.join(ROOT, 'assets', 'images', 'projects');

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();

  const files = fs.readdirSync(PROJ).filter(f => f.endsWith('.webp')).sort();
  const dims = {};

  for (const f of files) {
    await page.goto(pathToFileURL(path.join(PROJ, f)).href);
    dims[f] = await page.evaluate(async () => {
      const img = document.querySelector('img');
      if (!img) return null;
      if (!img.complete) await new Promise(r => { img.onload = r; img.onerror = r; });
      return { w: img.naturalWidth, h: img.naturalHeight };
    });
  }

  await browser.close();

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const re = /assets\/images\/projects\/([\w.-]+\.webp)[\s\S]*?width="(\d+)" height="(\d+)"/g;
  const declared = {};
  let m;
  while ((m = re.exec(html))) declared[m[1]] = { w: +m[2], h: +m[3] };

  console.log('file'.padEnd(38) + 'actual'.padEnd(14) + 'declared'.padEnd(14) + 'match');
  console.log('-'.repeat(70));
  for (const f of files) {
    const d = dims[f];
    const dec = declared[f];
    const ok = dec && d && dec.w === d.w && dec.h === d.h ? 'OK' : 'MISMATCH';
    console.log(f.padEnd(38) +
      (d.w + 'x' + d.h).padEnd(14) +
      (dec ? dec.w + 'x' + dec.h : '(none)').padEnd(14) + ok);
  }
})();
