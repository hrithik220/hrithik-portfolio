/* Check whether the metric-matched fallback faces are actually rendering.
 *
 * `size-adjust` only takes effect once the face is the one being used to
 * draw. This measures the rendered width of a headline-sized string with
 * the web font, with the fallback face alone, and with the fallback face
 * plus its overrides, so the overrides can be confirmed rather than
 * assumed.
 *
 * Usage: node .dev-tools/diag-fallback-face.js [url]
 */
const puppeteer = require('puppeteer');

const BASE = process.argv[2] || 'http://127.0.0.1:8905/';

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'], protocolTimeout: 240000 });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

  await page.goto(BASE, { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 3000));

  const out = await page.evaluate(async () => {
    await document.fonts.ready;

    const faces = [];
    document.fonts.forEach((f) => {
      faces.push({ family: f.family, status: f.status, unicodeRange: f.unicodeRange });
    });

    const probe = document.createElement('span');
    probe.textContent = 'I build software that holds up under load';
    probe.style.cssText =
      'position:absolute;left:-9999px;top:0;font-size:45.76px;line-height:.97;letter-spacing:-.042em;white-space:nowrap;';
    document.body.appendChild(probe);

    function metricsOf(family) {
      probe.style.fontFamily = family;
      const r = probe.getBoundingClientRect();
      const m = document.createElement('canvas').getContext('2d');
      m.font = `45.76px ${family}`;
      const t = m.measureText('Hxg');
      return {
        width: r.width,
        height: r.height,
        ascent: t.fontBoundingBoxAscent,
        descent: t.fontBoundingBoxDescent
      };
    }

    const res = {
      faces: faces.filter((f) => f.family.includes('Fallback') || !f.family.includes(' ')),
      loaded: document.fonts.status,
      widths: {
        newsreader: metricsOf("'Newsreader'"),
        fallbackOnly: metricsOf("'Newsreader Fallback'"),
        georgia: metricsOf('Georgia')
      }
    };
    probe.remove();
    return res;
  });

  console.log('=== document.fonts ===');
  console.log('  status:', out.loaded);
  for (const f of out.faces) {
    console.log(`  ${f.family.padEnd(28)} ${f.status}`);
  }
  console.log('=== metrics (45.76px) ===');
  for (const [k, v] of Object.entries(out.widths)) {
    console.log(
      `  ${k.padEnd(16)} width=${v.width.toFixed(2)}  height=${v.height.toFixed(2)}  asc=${v.ascent.toFixed(2)}  desc=${v.descent.toFixed(2)}`
    );
  }

  await browser.close();
})();
