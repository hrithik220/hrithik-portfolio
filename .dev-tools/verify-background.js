/* Verify the ambient brand field behaves correctly:
 *   1. Reduced motion: the forms are present and visible but not moving.
 *   2. Tab hidden: the forms are paused via animation-play-state.
 *   3. Normal motion: the forms are actually animating.
 *   4. The layer never sits above the content in the stacking order.
 */
const puppeteer = require('puppeteer');
const { launchBrowser, closeBrowser } = require('./browser');

const BASE = process.argv[2] || 'http://127.0.0.1:8899/';

async function readField(page) {
  return page.evaluate(() => {
    const forms = Array.from(document.querySelectorAll('.brand-field__form'));
    const field = document.querySelector('.brand-field');
    const cs = field ? getComputedStyle(field) : null;
    const body = getComputedStyle(document.body);

    const sample = forms.map(f => {
      const c = getComputedStyle(f);
      return {
        cls: (f.getAttribute('class') || '').split(/\s+/).pop(),
        transform: c.transform,
        opacity: c.opacity,
        playState: c.animationPlayState,
        animationName: c.animationName,
        duration: c.animationDuration,
        position: c.position,
        zIndex: c.zIndex,
        pointerEvents: c.pointerEvents,
        rect: (() => { const r = f.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; })()
      };
    });

    /* Confirm the layer is behind the content. */
    const main = document.querySelector('main');
    const mainZ = main ? getComputedStyle(main).zIndex : null;
    const bodyChildZ = getComputedStyle(main.parentElement).zIndex;

    return {
      forms: sample,
      fieldZ: cs ? cs.zIndex : null,
      fieldPosition: cs ? cs.position : null,
      fieldPointerEvents: cs ? cs.pointerEvents : null,
      mainZ,
      bodyChildZ,
      bodyBg: body.backgroundColor
    };
  });
}

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'], protocolTimeout: 120000 });

  /* ---- 1. Normal motion ---- */
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 1200));

    const a = await readField(page);
    await new Promise(r => setTimeout(r, 1400));
    const b = await readField(page);

    const moved = a.forms.filter((f, i) => f.transform !== b.forms[i].transform);
    console.log('--- normal motion ---');
    console.log('  field position/z-index : ' + a.fieldPosition + ' / ' + a.fieldZ);
    console.log('  field pointer-events   : ' + a.fieldPointerEvents);
    console.log('  body child z-index     : ' + a.bodyChildZ + '   main z-index: ' + a.mainZ);
    console.log('  forms found            : ' + a.forms.length);
    a.forms.forEach(f => console.log('    ' + f.cls.padEnd(22) + f.animationName + ' ' + f.duration +
      ' play=' + f.playState + ' opacity=' + f.opacity + ' pos=' + f.position + ' z=' + f.zIndex +
      ' pe=' + f.pointerEvents + ' ' + f.rect.w + 'x' + f.rect.h));
    console.log('  forms animating        : ' + moved.length + '/' + a.forms.length +
      (moved.length === a.forms.length ? '  (all moving)' : '  (SOME STATIC)'));
    await page.close();
  }

  /* ---- 2. Reduced motion ---- */
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 1200));

    const a = await readField(page);
    await new Promise(r => setTimeout(r, 1400));
    const b = await readField(page);
    const moved = a.forms.filter((f, i) => f.transform !== b.forms[i].transform);
    const visible = a.forms.filter(f => parseFloat(f.opacity) > 0.05);

    console.log('');
    console.log('--- prefers-reduced-motion: reduce ---');
    a.forms.forEach(f => console.log('    ' + f.cls.padEnd(22) + 'anim=' + f.animationName +
      ' play=' + f.playState + ' opacity=' + f.opacity));
    console.log('  forms moving           : ' + moved.length + ' (expected 0)');
    console.log('  forms visible          : ' + visible.length + '/' + a.forms.length + ' (expected all)');
    await page.close();
  }

  /* ---- 3. Tab hidden ---- */
  {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 1000));

    const before = await page.evaluate(() =>
      document.querySelector('.brand-field').classList.contains('brand-field--paused'));
    // Emulate the document being hidden.
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await new Promise(r => setTimeout(r, 300));
    const after = await page.evaluate(() => {
      const forms = Array.from(document.querySelectorAll('.brand-field__form'));
      return {
        paused: document.querySelector('.brand-field').classList.contains('brand-field--paused'),
        playStates: forms.map(f => getComputedStyle(f).animationPlayState)
      };
    });
    console.log('');
    console.log('--- tab hidden ---');
    console.log('  paused before hide     : ' + before + ' (expected false)');
    console.log('  paused after hide      : ' + after.paused + ' (expected true)');
    console.log('  play-states            : ' + after.playStates.join(', ') + ' (expected all paused)');
    await page.close();
  }

  await browser.close();
})();
