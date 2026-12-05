/* Measure the showcase geometry so layout problems are diagnosed from
   real numbers rather than guessed at.
 * Usage: node inspect-showcase.js
 */
const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  await page.goto('http://127.0.0.1:8899/', { waitUntil: 'networkidle0' });
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.7;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise(r => setTimeout(r, 100));
    }
  });
  await new Promise(r => setTimeout(r, 1200));

  const data = await page.evaluate(() => {
    const items = [];
    document.querySelectorAll('.showcase__item').forEach(item => {
      const visual = item.querySelector('.showcase__visual');
      const copy = item.querySelector('.showcase__copy');
      const back = item.querySelector('.compose__back');
      const device = item.querySelector('.device');
      const vr = visual.getBoundingClientRect();
      const cr = copy.getBoundingClientRect();
      const br = back ? back.getBoundingClientRect() : null;
      const dr = device ? device.getBoundingClientRect() : null;
      const cols = getComputedStyle(item).gridTemplateColumns;
      items.push({
        id: item.id,
        gridCols: cols,
        visual: { l: Math.round(vr.left), r: Math.round(vr.right), w: Math.round(vr.width), h: Math.round(vr.height) },
        copy: { l: Math.round(cr.left), r: Math.round(cr.right) },
        back: br ? { l: Math.round(br.left), r: Math.round(br.right), w: Math.round(br.width), h: Math.round(br.height) } : null,
        device: dr ? { l: Math.round(dr.left), r: Math.round(dr.right), w: Math.round(dr.width) } : null,
        // Does the back layer spill past the visual column?
        backOverflowsVisual: br ? Math.round(br.right - vr.right) : null,
        // Does the back layer collide with the copy column?
        backHitsCopy: br ? br.right > cr.left : null,
        deviceOverflows: dr ? Math.round(dr.right - vr.right) : null
      });
    });
    return { items, docW: document.documentElement.scrollWidth };
  });

  console.log(JSON.stringify(data, null, 1));
  await browser.close();
})();
