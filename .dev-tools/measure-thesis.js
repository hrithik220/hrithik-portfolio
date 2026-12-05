/* Measure the thesis figure box and the image inside it at every tested
 * viewport, so the desktop change can be judged against a recorded baseline
 * and the mobile presentation confirmed unchanged.
 */
const puppeteer = require('puppeteer');

const BASE = process.argv[2] || 'http://127.0.0.1:8899/';

const VIEWPORTS = [
  { w: 1920, h: 1080, label: 'desktop' },
  { w: 1440, h: 900, label: 'desktop' },
  { w: 1366, h: 768, label: 'laptop' },
  { w: 1024, h: 768, label: 'laptop/tablet' },
  { w: 768, h: 1024, label: 'tablet' },
  { w: 430, h: 932, label: 'mobile' },
  { w: 390, h: 844, label: 'mobile' },
  { w: 360, h: 800, label: 'mobile' }
];

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });

  console.log('viewport   figure-box   image-w   image-h   ratio      wrap');
  console.log('-'.repeat(74));

  for (const v of VIEWPORTS) {
    const page = await browser.newPage();
    await page.setViewport({ width: v.w, height: v.h, deviceScaleFactor: 1 });
    await page.goto(BASE, { waitUntil: 'networkidle0' });

    const m = await page.evaluate(() => {
      const fig = document.querySelector('.case__figure');
      const img = fig && fig.querySelector('img');
      const wrap = document.querySelector('#research .wrap');
      if (!img) return null;
      const ir = img.getBoundingClientRect();
      const fr = fig.getBoundingClientRect();
      const wr = wrap ? wrap.getBoundingClientRect() : null;
      return {
        figW: Math.round(fr.width),
        figH: Math.round(fr.height),
        imgW: Math.round(ir.width),
        imgH: Math.round(ir.height),
        ratio: (ir.height / ir.width).toFixed(4),
        wrapW: wr ? Math.round(wr.width) : 0,
        // The declared aspect ratio, for comparison with the rendered one.
        attrW: img.getAttribute('width'),
        attrH: img.getAttribute('height'),
        cssMaxWidth: getComputedStyle(img).maxWidth,
        cssWidth: getComputedStyle(img).width
      };
    });

    if (!m) { console.log(v.w + 'px: no .case__figure found'); await page.close(); continue; }

    const attrRatio = (m.attrH / m.attrW).toFixed(4);
    const ratioOk = Math.abs(parseFloat(m.ratio) - parseFloat(attrRatio)) < 0.02 ? 'ok' : 'DISTORTED';

    console.log(
      String(v.w).padStart(5) + 'px   ' +
      String(m.figW).padStart(9) + '   ' +
      String(m.imgW).padStart(7) + '   ' +
      String(m.imgH).padStart(7) + '   ' +
      (m.ratio + ' ' + ratioOk).padEnd(12) +
      String(m.wrapW).padStart(6)
    );

    await page.close();
  }

  await browser.close();
})();
