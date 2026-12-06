// Crop the text block of the outer carousel cards so the small vertical
// drift between consecutive rows can be looked at directly.
const puppeteer = require('puppeteer');
const path = require('path');

const URL = process.argv[2] || 'http://127.0.0.1:8899/';
const OUT = path.join(__dirname, 'shots');

(async () => {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 2 });
  await page.goto(URL, { waitUntil: 'networkidle2' });
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.85;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 90));
    }
    /* Scroll the deck to the middle of the viewport and wait for the
       carousel transition to settle. */
    const deck = document.getElementById('projectCarousel');
    if (deck) {
      const r = deck.getBoundingClientRect();
      const top = r.top + window.scrollY - (window.innerHeight - r.height) / 2;
      window.scrollTo({ top: Math.max(0, top), behavior: 'instant' });
    }
    await new Promise((r) => setTimeout(r, 1400));
  });

  /* Screenshot the deck itself, then let the caller look at it. The
     cards are absolutely positioned inside a transformed stage, so
     cropping them by their own rect is unreliable; the deck's own box
     is stable. */
  const deck = await page.evaluate(() => {
    const el = document.getElementById('projectCarousel');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      x: Math.max(0, r.left),
      y: Math.max(0, r.top),
      width: Math.min(r.width, window.innerWidth),
      height: Math.min(r.height, window.innerHeight)
    };
  });

  if (deck && deck.width > 100 && deck.height > 100) {
    await page.screenshot({ path: path.join(OUT, 'crop-deck.png'), clip: deck });
    console.log('cropped deck', JSON.stringify(deck));
  } else {
    console.log('deck not in view', JSON.stringify(deck));
  }

  await browser.close();
})();
