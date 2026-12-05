/* Derive correct ascent-override / descent-override values.
 *
 * `ascent-override` is a percentage of the font size, not of the
 * original face's ascent, so it has to be computed from the em box of
 * the web font rather than from a ratio between the two faces. This
 * reports the em-box percentages for the web font and its fallback so
 * the override values can be set directly from the measurement.
 *
 * Usage: node .dev-tools/measure-font-metrics.js [url]
 */
const puppeteer = require('puppeteer');

const BASE = process.argv[2] || 'http://127.0.0.1:8905/';
const SIZE = 100;

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'], protocolTimeout: 240000 });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

  await page.goto(BASE, { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 3000));

  const rows = await page.evaluate(async (size) => {
    await document.fonts.ready;
    const m = document.createElement('canvas').getContext('2d');

    function box(family) {
      m.font = `${size}px ${family}`;
      const t = m.measureText('Hxg');
      return {
        width: t.width,
        ascentPct: (t.fontBoundingBoxAscent / size) * 100,
        descentPct: (t.fontBoundingBoxDescent / size) * 100
      };
    }

    return [
      { name: 'display', web: box("'Newsreader'"), fallback: box('Georgia') },
      { name: 'sans', web: box("'Inter'"), fallback: box('Arial') },
      { name: 'mono', web: box("'JetBrains Mono'"), fallback: box('Consolas') }
    ];
  }, SIZE);

  console.log('=== override values to use (percentages of the em) ===');
  for (const r of rows) {
    console.log(`  ${r.name}:`);
    console.log(
      `     web      ascent=${r.web.ascentPct.toFixed(2)}%  descent=${r.web.descentPct.toFixed(2)}%  width=${r.web.width.toFixed(2)}`
    );
    console.log(
      `     fallback ascent=${r.fallback.ascentPct.toFixed(2)}%  descent=${r.fallback.descentPct.toFixed(2)}%  width=${r.fallback.width.toFixed(2)}`
    );
    console.log(
      `     -> ascent-override: ${r.web.ascentPct.toFixed(2)}%   descent-override: ${r.web.descentPct.toFixed(2)}%   size-adjust: ${((r.web.width / r.fallback.width) * 100).toFixed(2)}%`
    );
  }

  await browser.close();
})();
