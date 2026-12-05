/* Measure the real geometry of each showcase row: column widths, copy
 * overflow (is the text clipped?), and whether buttons escape the column.
 */
const puppeteer = require('puppeteer');

const BASE = process.argv[2] || 'http://127.0.0.1:8899/';

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });
  await page.goto(BASE, { waitUntil: 'networkidle0' });

  const rows = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('.showcase__item').forEach((item, i) => {
      const visual = item.querySelector('.showcase__visual');
      const copy = item.querySelector('.showcase__copy');
      const title = item.querySelector('.showcase__title');
      if (!visual || !copy) return;

      const vr = visual.getBoundingClientRect();
      const cr = copy.getBoundingClientRect();
      const cs = getComputedStyle(copy);

      // Find any descendant whose text overflows the copy column.
      const overflowing = [];
      copy.querySelectorAll('p, h3, a, span').forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.width === 0) return;
        if (r.right > cr.right + 1 || r.left < cr.left - 1) {
          overflowing.push({
            tag: el.tagName,
            cls: (el.className || '').toString().slice(0, 28),
            overRight: Math.round(r.right - cr.right),
            overLeft: Math.round(cr.left - r.left),
            text: el.textContent.trim().slice(0, 40)
          });
        }
      });

      // Elements whose own scrollWidth exceeds their clientWidth (clipped).
      const clipped = [];
      copy.querySelectorAll('*').forEach(el => {
        if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) {
          clipped.push({
            tag: el.tagName,
            cls: (el.className || '').toString().slice(0, 28),
            scrollW: el.scrollWidth, clientW: el.clientWidth
          });
        }
      });

      out.push({
        i: i + 1,
        title: title ? title.textContent.trim() : '(no title)',
        gridCols: cs.gridTemplateColumns,
        visualW: Math.round(vr.width),
        copyW: Math.round(cr.width),
        copyRight: Math.round(cr.right),
        overflowing: overflowing.slice(0, 4),
        clipped: clipped.slice(0, 4)
      });
    });
    return out;
  });

  for (const r of rows) {
    console.log('--- ' + r.i + '. ' + r.title + ' ---');
    console.log('  grid cols     : ' + r.gridCols);
    console.log('  visual / copy : ' + r.visualW + 'px / ' + r.copyW + 'px  (copy right edge ' + r.copyRight + ')');
    if (r.overflowing.length) {
      console.log('  OVERFLOW      :');
      r.overflowing.forEach(o => console.log('     ' + o.tag + '.' + o.cls +
        ' overRight=' + o.overRight + ' overLeft=' + o.overLeft + ' | ' + o.text));
    } else {
      console.log('  overflow      : none');
    }
    if (r.clipped.length) {
      console.log('  CLIPPED       :');
      r.clipped.forEach(c => console.log('     ' + c.tag + '.' + c.cls + ' scrollW=' + c.scrollW + ' clientW=' + c.clientW));
    }
  }

  await browser.close();
})();
