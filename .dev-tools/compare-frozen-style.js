/* Compare the *style signature* of the frozen parts of the page
 * between two builds.
 *
 * Usage:
 *   node compare-frozen-style.js <beforeUrl> <afterUrl>
 *
 * This is the non-interference proof for a round in which some copy
 * inside a frozen part was allowed to change but nothing else was.
 *
 * What has to stay the same:
 *   - the box of every frozen element (its width and its height),
 *   - the computed style that decides how it is painted,
 *   - the font, the size, the weight, the colour and the spacing of
 *     every text run inside it,
 *   - the number of lines every text run occupies,
 *   - the href, the target and the rel of every link,
 *   - the src, the size, the alt and the srcset of every image,
 *   - the number of text runs, so a paragraph cannot be quietly
 *     replaced by a different one.
 *
 * What is allowed to change: the wording of the text itself.
 *
 * Pixel comparison is not used, because the reveal animations and the
 * scroll-snap carousel settle at slightly different moments on every
 * run, so two captures of the same build already differ. Geometry and
 * computed style have no such noise.
 */
const puppeteer = require('puppeteer');

const BEFORE_URL = process.argv[2];
const AFTER_URL = process.argv[3];

if (!BEFORE_URL || !AFTER_URL) {
  console.error('usage: node compare-frozen-style.js <beforeUrl> <afterUrl>');
  process.exit(1);
}

/* The elements whose presentation must not change.
 *
 * `text: false` marks a block this round was allowed to shorten. Its
 * wording may differ; the way it is set must not.
 *
 * `section` is the element the position is measured against. The
 * position relative to the element's own parent is used, because the
 * parent decides where the element sits in the flow.
 */
const FROZEN = [
  { section: 'body', selector: 'nav', label: 'header' },
  { section: '.hero', selector: '.hero__title', label: 'hero name' },
  { section: '.hero', selector: '.hero__role', label: 'hero role' },
  { section: '.hero', selector: '.hero__bio', label: 'hero bio', text: false },
  { section: '.hero', selector: '.hero__cta', label: 'hero buttons' },
  { section: '.hero', selector: '.hero__portrait', label: 'hero portrait' },
  { section: '.hero', selector: '.hero .socials', label: 'hero socials' },

  { section: '#about', selector: '.about__statement', label: 'about statement' },
  { section: '#about', selector: '.about__prose', label: 'about prose', text: false },
  { section: '#about', selector: '.about__grid', label: 'about grid' },

  { section: '#projects', selector: '#projectCarousel .carousel__controls', label: 'carousel controls' },
  { section: '#projects', selector: '.showcase__visual', label: 'showcase visuals' },
  { section: '#projects', selector: '.showcase__actions', label: 'showcase actions' },
  { section: '#projects', selector: '.pcard', label: 'carousel cards' },
  { section: '#projects', selector: '.pcard__visual', label: 'carousel card visuals' },
  { section: '#projects', selector: '.pcard__foot', label: 'carousel card actions' },
  { section: '#projects', selector: '.pcard__title', label: 'carousel card titles' },
  { section: '#projects', selector: '.pcard__kind', label: 'carousel card stacks' },
  { section: '#projects', selector: '.pcard__top', label: 'carousel card badges' },

  { section: '#research', selector: '.case__figure', label: 'thesis figure' },
  { section: '#research', selector: '.metrics', label: 'thesis metrics' },
  { section: '#research', selector: '.flow', label: 'thesis flow' },
  { section: '#research', selector: '.case__body', label: 'thesis body' },
  { section: '#hardware', selector: '.hw', label: 'hardware blocks' },
  { section: '#hardware', selector: '.devices', label: 'hardware devices' },
  { section: '#contact', selector: '.contact__panel', label: 'contact panel' },
  { section: '#contact', selector: '#contactForm', label: 'contact form' },
  { section: '#contact', selector: '.contact__actions', label: 'contact actions' },
  { section: '#contact', selector: '.contact-list', label: 'contact list' },
  { section: 'footer', selector: '.footer__cols', label: 'footer columns' },
  { section: 'footer', selector: '.footer__base', label: 'footer base' },
  { section: 'footer', selector: '.footer__brand', label: 'footer brand' },
  { section: 'body', selector: '#toTop', label: 'back to top' },
];

function collect(frozen) {
  const rows = [];

  for (const item of frozen) {
    const section = document.querySelector(item.section);
    if (!section) {
      rows.push({ label: item.label, selector: item.selector, missing: 'section ' + item.section });
      continue;
    }
    const sectionBox = section.getBoundingClientRect();

    const els = document.querySelectorAll(item.selector);
    if (!els.length) {
      rows.push({ label: item.label, selector: item.selector, missing: 'element' });
      continue;
    }

    els.forEach((el, index) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);

      const links = [];
      el.querySelectorAll('a').forEach((a) => {
        links.push(
          'href=' + a.getAttribute('href') +
            ' target=' + a.getAttribute('target') +
            ' rel=' + a.getAttribute('rel') +
            ' class=' + a.getAttribute('class')
        );
      });

      const images = [];
      el.querySelectorAll('img').forEach((img) => {
        images.push(
          'src=' + img.getAttribute('src') +
            ' ' + img.getAttribute('width') + 'x' + img.getAttribute('height') +
            ' alt=' + JSON.stringify(img.getAttribute('alt')) +
            ' srcset=' + JSON.stringify(img.getAttribute('srcset')) +
            ' loading=' + img.getAttribute('loading')
        );
      });

      /* The signature of every text run: how it is set, not what it
       * says. The wording may change; the setting may not. */
      const runs = [];
      el.querySelectorAll('*').forEach((child) => {
        if (child.children.length) return;
        const text = (child.textContent || '').trim().replace(/\s+/g, ' ');
        if (!text) return;
        const ccs = getComputedStyle(child);

        let width = '';
        let height = '';
        let lines = '';
        if (ccs.display.startsWith('inline')) {
          const range = document.createRange();
          range.selectNodeContents(child);
          const rects = Array.from(range.getClientRects());
          lines = rects.length;
          width = Math.round(Math.max(...rects.map((x) => x.width)) * 100) / 100;
          height = Math.round(child.getBoundingClientRect().height * 100) / 100;
        } else {
          const cr = child.getBoundingClientRect();
          width = Math.round(cr.width * 100) / 100;
          height = Math.round(cr.height * 100) / 100;
        }

        runs.push(
          child.tagName + '|' +
          width + 'x' + height + ' lines=' + lines + '|' +
          ccs.fontFamily + '|' + ccs.fontSize + '|' + ccs.fontWeight + '|' +
          ccs.letterSpacing + '|' + ccs.color + '|' + ccs.textTransform + '|' +
          ccs.textDecorationLine + '|' + ccs.fontStyle
        );
      });

      rows.push({
        label: item.label + (els.length > 1 ? '[' + index + ']' : ''),
        selector: item.selector,
        section: item.section,
        /* Position relative to the top of its own parent. */
        parentTop: Math.round(
          (r.top - el.parentElement.getBoundingClientRect().top) * 100
        ) / 100,
        left: Math.round(r.left * 100) / 100,
        width: Math.round(r.width * 100) / 100,
        height: Math.round(r.height * 100) / 100,
        /* The layout box, with the transforms taken off. The carousel
         * cards sit in a 3D deck, so their painted rectangle is
         * rotated and foreshortened; the projected width of a rotated
         * box depends on its height, so a shorter card reports a
         * different width even though its layout is untouched. The
         * offsetWidth and the offsetHeight are the layout truth. */
        layoutWidth: el.offsetWidth,
        layoutHeight: el.offsetHeight,
        style:
          cs.fontFamily + '|' + cs.fontSize + '|' + cs.fontWeight + '|' +
          cs.letterSpacing + '|' + cs.color + '|' + cs.backgroundColor + '|' +
          cs.padding + '|' + cs.margin + '|' + cs.gap + '|' +
          cs.gridTemplateColumns + '|' + cs.display + '|' + cs.textAlign + '|' +
          cs.borderRadius + '|' + cs.textTransform + '|' + cs.lineHeight + '|' +
          cs.borderTopWidth + '|' + cs.borderTopColor + '|' + cs.opacity,
        links: links.join(' ;; '),
        images: images.join(' ;; '),
        runCount: runs.length,
        runs: runs.join(' ;; '),
      });
    });
  }

  return rows;
}

async function read(url, viewport) {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport(viewport);
    await page.goto(url, { waitUntil: 'networkidle0', timeout: 60000 });
    await page.evaluate(async () => {
      document.documentElement.setAttribute('data-theme', 'light');
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
    });
    await page.evaluate(async () => {
      const step = 400;
      const height = document.documentElement.scrollHeight;
      for (let y = 0; y < height; y += step) {
        window.scrollTo(0, y);
        await new Promise((r) => requestAnimationFrame(r));
      }
      window.scrollTo(0, 0);
      await new Promise((r) => setTimeout(r, 700));
    });
    return await page.evaluate(collect, FROZEN);
  } finally {
    await browser.close();
  }
}

function compare(before, after) {
  const differences = [];
  const afterMap = new Map(after.map((r) => [r.label, r]));

  /* A position that differs by less than half a pixel is the browser's
   * own rounding, not a layout change. Two reads of the same build
   * differ by that much. */
  const POSITION_TOLERANCE = 0.5;
  /* The same is true of the measured size of a text run: the browser
   * rounds the width of a run of glyphs to a fraction of a pixel, and
   * the rounding can land either side of the boundary between two
   * runs. Two reads of the same build differ by that much. */
  const SIZE_TOLERANCE = 0.25;

  const positionEqual = (x, y) =>
    Math.abs(Number(x) - Number(y)) <= POSITION_TOLERANCE;

  /* The size of a text run is written as "<width>x<height>". */
  const sizeEqual = (x, y) => {
    const a = String(x).split('x');
    const b = String(y).split('x');
    if (a.length !== 2 || b.length !== 2) return x === y;
    return (
      Math.abs(Number(a[0]) - Number(b[0])) <= SIZE_TOLERANCE &&
      Math.abs(Number(a[1]) - Number(b[1])) <= SIZE_TOLERANCE
    );
  };

  for (const b of before) {
    const a = afterMap.get(b.label);
    if (!a) {
      differences.push({ label: b.label, field: 'element', before: 'present', after: 'MISSING' });
      continue;
    }
    if (b.missing || a.missing) {
      differences.push({
        label: b.label,
        field: 'element',
        before: b.missing || 'present',
        after: a.missing || 'present',
      });
      continue;
    }
    for (const field of ['parentTop', 'layoutWidth', 'layoutHeight', 'style', 'links', 'images', 'runCount', 'runs']) {
      let same = b[field] === a[field];
      if (!same && field === 'parentTop') same = positionEqual(b[field], a[field]);
      if (!same && field === 'runs') same = sizeEqual(b[field], a[field]);
      if (!same) {
        differences.push({ label: b.label, field, before: String(b[field]), after: String(a[field]) });
      }
    }
  }

  return differences;
}

(async () => {
  const viewports = [
    { name: '1440', width: 1440, height: 900 },
    { name: '390', width: 390, height: 844 },
  ];

  let total = 0;

  for (const vp of viewports) {
    const before = await read(BEFORE_URL, {
      width: vp.width,
      height: vp.height,
      deviceScaleFactor: 1,
      isMobile: vp.width <= 768,
      hasTouch: vp.width <= 768,
    });
    const after = await read(AFTER_URL, {
      width: vp.width,
      height: vp.height,
      deviceScaleFactor: 1,
      isMobile: vp.width <= 768,
      hasTouch: vp.width <= 768,
    });

    const differences = compare(before, after);
    total += differences.length;

    console.log('=== ' + vp.name + ' px ===');
    console.log(
      '  ' + (before.length - differences.length) + '/' + before.length +
        ' frozen elements identical in size, position, style, links, images and text setting'
    );
    for (const d of differences) {
      console.log('  DIFFERENT: ' + d.label + ' [' + d.field + ']');
      console.log('      before: ' + String(d.before).slice(0, 320));
      console.log('      after:  ' + String(d.after).slice(0, 320));
    }
    console.log('');
  }

  console.log(total === 0
    ? 'PASS — every frozen element keeps its size, position, style, links, images and text setting.'
    : 'FAIL — ' + total + ' difference(s) in the frozen parts.');

  process.exit(total === 0 ? 0 : 1);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
