// Confirm that over http/https the two display faces are still preloaded
// (a crossorigin font preload, reused by the CSS request) and that the
// preload is not issued twice.
const puppeteer = require('puppeteer');
const { launchBrowser, closeBrowser } = require('./browser');

const URL = process.argv[2] || 'http://127.0.0.1:8899/';

(async () => {
  const browser = await launchBrowser();
  const page = await browser.newPage();

  const fontRequests = [];
  page.on('request', (r) => {
    if (r.resourceType() === 'font') fontRequests.push(r.url().split('/').pop());
  });

  await page.goto(URL, { waitUntil: 'networkidle2', timeout: 30000 });
  await new Promise((r) => setTimeout(r, 1200));

  const preloadInfo = await page.evaluate(() => {
    const links = Array.from(document.querySelectorAll('link[rel="preload"][as="font"]'));
    return links.map((l) => ({ href: l.href.split('/').pop(), crossOrigin: l.crossOrigin }));
  });

  console.log('preload links injected:', JSON.stringify(preloadInfo));
  console.log('font requests:', JSON.stringify(fontRequests));

  const newsreaderRoman = fontRequests.filter((f) => f === 'newsreader-var-latin.woff2').length;
  const newsreaderItalic = fontRequests.filter((f) => f === 'newsreader-var-italic-latin.woff2').length;

  const checks = [
    ['two font preloads are injected', preloadInfo.length === 2, preloadInfo.length],
    ['preloads are crossorigin', preloadInfo.every((p) => p.crossOrigin === 'anonymous'), JSON.stringify(preloadInfo.map((p) => p.crossOrigin))],
    ['roman face fetched exactly once', newsreaderRoman === 1, newsreaderRoman],
    ['italic face fetched exactly once', newsreaderItalic === 1, newsreaderItalic],
  ];

  let failed = 0;
  for (const [label, ok, detail] of checks) {
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}  [${detail}]`);
  }
  console.log(failed ? `${failed} CHECK(S) FAILED` : 'ALL PRELOAD CHECKS PASSED');
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
