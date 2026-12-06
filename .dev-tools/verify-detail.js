/* Distinguishes real defects from measurement artifacts.
 * Scrolls the full page so lazy images load, and excludes elements that are
 * inside a closed drawer or deliberately positioned off-screen.
 */
const puppeteer = require('puppeteer');
const { launchBrowser, closeBrowser } = require('./browser');

const URL = process.argv[2] || 'http://127.0.0.1:8899/';
const WIDTHS = [1920, 1440, 1024, 768, 430, 390, 360];

(async () => {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-setuid-sandbox'] });

  for (const width of WIDTHS) {
    const page = await browser.newPage();
    await page.setViewport({ width, height: 900 });
    await page.goto(URL, { waitUntil: 'networkidle2', timeout: 45000 });

    // Force every lazy image to load by scrolling the whole page.
    await page.evaluate(async () => {
      const step = window.innerHeight * 0.8;
      for (let y = 0; y < document.body.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise(r => setTimeout(r, 120));
      }
      window.scrollTo(0, 0);
      // Swap lazy images to eager and wait for decode.
      document.querySelectorAll('img[loading="lazy"]').forEach(i => { i.loading = 'eager'; });
      await Promise.all(Array.from(document.images).map(i => i.decode().catch(() => {})));
      await new Promise(r => setTimeout(r, 500));
    });

    const r = await page.evaluate(() => {
      const docW = document.documentElement.clientWidth;

      const isHidden = el => {
        if (el.closest('.drawer') && el.closest('.drawer').getAttribute('data-open') !== 'true') return true;
        if (el.classList.contains('skip-link') || el.closest('.skip-link')) return true;
        if (el.closest('.honeypot')) return true;
        const s = getComputedStyle(el);
        if (s.visibility === 'hidden' || s.display === 'none' || s.opacity === '0') return true;
        return false;
      };

      const overflowing = [];
      document.querySelectorAll('body *').forEach(el => {
        if (isHidden(el)) return;
        const b = el.getBoundingClientRect();
        if (b.width === 0 || b.height === 0) return;
        if (getComputedStyle(el).position === 'fixed') return;
        if (b.right > docW + 1) {
          overflowing.push({
            tag: el.tagName.toLowerCase(),
            cls: String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || '').slice(0, 50),
            left: Math.round(b.left), right: Math.round(b.right),
            text: (el.textContent || '').trim().slice(0, 24)
          });
        }
      });

      const imgs = Array.from(document.images).map(i => ({
        src: i.getAttribute('src'),
        ok: i.complete && i.naturalWidth > 0,
        nat: i.naturalWidth + 'x' + i.naturalHeight,
        rendered: Math.round(i.getBoundingClientRect().width) + 'x' + Math.round(i.getBoundingClientRect().height),
        loading: i.getAttribute('loading') || 'eager'
      }));

      // Nav action cluster width vs available space
      const nav = document.querySelector('.nav__inner');
      const actions = document.querySelector('.nav__actions');
      const wm = document.querySelector('.wordmark');

      return {
        docW,
        scrollW: document.documentElement.scrollWidth,
        overflowing: overflowing.slice(0, 10),
        images: imgs,
        navInnerW: nav ? Math.round(nav.getBoundingClientRect().width) : 0,
        navActionsW: actions ? Math.round(actions.getBoundingClientRect().width) : 0,
        navActionsRight: actions ? Math.round(actions.getBoundingClientRect().right) : 0,
        wordmarkW: wm ? Math.round(wm.getBoundingClientRect().width) : 0,
        wordmarkRight: wm ? Math.round(wm.getBoundingClientRect().right) : 0
      };
    });

    const broken = r.images.filter(i => !i.ok);
    console.log('\n=== ' + width + 'px ===');
    console.log('  docW=' + r.docW + ' scrollW=' + r.scrollW + ' overflow=' + (r.scrollW - r.docW) + 'px');
    console.log('  nav: inner=' + r.navInnerW + ' wordmark=' + r.wordmarkW + '(right ' + r.wordmarkRight + ') actions=' + r.navActionsW + '(right ' + r.navActionsRight + ')');
    console.log('  real overflow elements: ' + (r.overflowing.length ? JSON.stringify(r.overflowing) : 'none'));
    console.log('  images: ' + r.images.length + ' total, ' + broken.length + ' broken');
    r.images.forEach(i => console.log('    ' + (i.ok ? 'OK  ' : 'FAIL') + ' ' + i.nat.padEnd(10) + ' -> ' + i.rendered.padEnd(10) + ' ' + i.loading.padEnd(6) + ' ' + i.src));

    await page.close();
  }
  await browser.close();
})().catch(e => { console.error('FAILED: ' + e.message); process.exit(2); });
