/* Run Lighthouse against a URL and print the scores and the core metrics.
 *
 * The browser is Microsoft Edge, headless. Lighthouse normally looks for
 * Chrome on the machine; `chromePath` is pointed at Edge instead, so the
 * audit runs in the same browser the rest of the checks use.
 *
 * Run: node .dev-tools/run-lighthouse.js [url] [preset]
 *   preset: mobile (default) or desktop
 */
const fs = require('fs');
const path = require('path');
const { findEdge } = require('./browser');

const TARGET = process.argv[2] || 'https://hrithiksilawat.vercel.app/';
const PRESET = process.argv[3] || 'mobile';

/* Lighthouse 13 is an ES module, so it is loaded with a dynamic import
 * rather than a require. */
const chromeLauncher = require('chrome-launcher');

(async () => {
  const { findEdge } = require('./browser');
  const { default: lighthouse } = await import('lighthouse');

  const edge = findEdge();
  if (!edge) {
    console.error('Microsoft Edge was not found on this machine.');
    process.exit(1);
  }

  let chrome;
  try {
    chrome = await chromeLauncher.launch({
      chromePath: edge,
      chromeFlags: [
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--hide-scrollbars',
        '--mute-audio'
      ]
    });

    const config = {
      extends: 'lighthouse:default',
      settings: {
        onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
        formFactor: PRESET === 'desktop' ? 'desktop' : 'mobile',
        screenEmulation: PRESET === 'desktop'
          ? { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false }
          : { mobile: true, width: 390, height: 844, deviceScaleFactor: 2.625, disabled: false },
        throttlingMethod: 'simulate'
      }
    };

    const runnerResult = await lighthouse(TARGET, { port: chrome.port, output: 'json', logLevel: 'error' }, config);
    const lhr = runnerResult.lhr;

    const outFile = path.join(__dirname, 'lighthouse-' + PRESET + '.json');
    fs.writeFileSync(outFile, runnerResult.report, 'utf8');

    console.log('=== Lighthouse: ' + PRESET + ' ===');
    console.log('URL: ' + TARGET);
    console.log('Browser: Microsoft Edge (headless)');
    console.log('');
    for (const key of Object.keys(lhr.categories)) {
      const cat = lhr.categories[key];
      console.log('  ' + key.padEnd(15) + Math.round(cat.score * 100));
    }
    console.log('');
    const a = lhr.audits;
    const metric = (id, label) => {
      const v = a[id] && a[id].displayValue ? a[id].displayValue : 'n/a';
      console.log('  ' + label.padEnd(24) + v);
    };
    console.log('--- Core metrics ---');
    metric('first-contentful-paint', 'First contentful paint');
    metric('largest-contentful-paint', 'Largest contentful paint');
    metric('total-blocking-time', 'Total blocking time');
    metric('cumulative-layout-shift', 'Cumulative layout shift');
    metric('speed-index', 'Speed index');
    metric('interactive', 'Time to interactive');
    console.log('');
    console.log('--- Diagnostics ---');
    metric('total-byte-weight', 'Total byte weight');
    metric('dom-size', 'DOM size');
    metric('unused-javascript', 'Unused JavaScript');
    metric('unused-css-rules', 'Unused CSS rules');
    metric('network-requests', 'Network requests');
    metric('render-blocking-resources', 'Render blocking');

    const fails = Object.values(a).filter(x => x.score !== null && x.score < 0.9 &&
      x.scoreDisplayMode === 'binary');
    if (fails.length) {
      console.log('');
      console.log('--- Audits below 0.9 ---');
      for (const f of fails) console.log('  ' + f.id + ' : ' + (f.title || ''));
    }

    console.log('');
    console.log('Full report: ' + outFile);
  } finally {
    if (chrome) await chrome.kill();
  }
})().catch(e => {
  console.error('Lighthouse failed: ' + e.message);
  process.exit(1);
});
