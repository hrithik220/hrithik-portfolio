/* Report the exact geometry of a shot-note and the images it reports as
 * overlapping, so the underlying layout problem is clear.
 */
const puppeteer = require('puppeteer');

const BASE = process.argv[2] || 'http://127.0.0.1:8899/';
const W = Number(process.argv[3]) || 1440;
const H = Number(process.argv[4]) || 900;

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'], protocolTimeout: 120000 });
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 1200));

  const data = await page.evaluate(() => {
    const out = [];
    const notes = Array.from(document.querySelectorAll('.shot-note'));
    const imgs = Array.from(document.querySelectorAll('main img'));

    notes.forEach((note, ni) => {
      const nr = note.getBoundingClientRect();
      const ncs = getComputedStyle(note);

      imgs.forEach((img) => {
        const ir = img.getBoundingClientRect();
        const x = Math.max(0, Math.min(nr.right, ir.right) - Math.max(nr.left, ir.left));
        const y = Math.max(0, Math.min(nr.bottom, ir.bottom) - Math.max(nr.top, ir.top));
        if (x * y <= 24) return;

        // Describe the image's containing block.
        let parent = img.parentElement;
        const chain = [];
        while (parent && chain.length < 4) {
          const pr = parent.getBoundingClientRect();
          const pcs = getComputedStyle(parent);
          chain.push({
            cls: (parent.getAttribute('class') || '').trim(),
            top: Math.round(pr.top),
            bottom: Math.round(pr.bottom),
            h: Math.round(pr.height),
            pos: pcs.position,
            of: pcs.overflow
          });
          parent = parent.parentElement;
        }

        out.push({
          noteIndex: ni,
          noteText: note.textContent.trim().slice(0, 45),
          noteRect: { top: Math.round(nr.top), bottom: Math.round(nr.bottom), h: Math.round(nr.height) },
          notePos: ncs.position,
          noteMarginTop: ncs.marginTop,
          imgSrc: (img.getAttribute('src') || '').split('/').pop(),
          imgRect: { top: Math.round(ir.top), bottom: Math.round(ir.bottom), h: Math.round(ir.height) },
          imgParentCls: (img.parentElement.getAttribute('class') || '').trim(),
          chain
        });
      });
    });
    return out;
  });

  for (const d of data) {
    console.log('--- note ' + d.noteIndex + ': "' + d.noteText + '" ---');
    console.log('  note rect   : top=' + d.noteRect.top + ' bottom=' + d.noteRect.bottom + ' h=' + d.noteRect.h +
      '  pos=' + d.notePos + ' margin-top=' + d.noteMarginTop);
    console.log('  img         : ' + d.imgSrc + '  top=' + d.imgRect.top + ' bottom=' + d.imgRect.bottom + ' h=' + d.imgRect.h);
    console.log('  img parent  : .' + d.imgParentCls);
    for (const c of d.chain) {
      console.log('     ancestor .' + c.cls + '  top=' + c.top + ' bottom=' + c.bottom + ' h=' + c.h + ' pos=' + c.pos + ' overflow=' + c.of);
    }
    console.log('');
  }

  await browser.close();
})();
