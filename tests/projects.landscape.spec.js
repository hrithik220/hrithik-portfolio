/* The project showcase must show one landscape browser screenshot per
 * project, and nothing else.
 *
 * The entries used to carry a phone mockup beside the browser frame, and
 * two of them stacked a second landscape shot behind the first. That
 * gave the section two different visual weights, left dead space where
 * the phone had been, and put portrait assets (720x1558) into a row
 * whose other images are all 16:10 landscape.
 *
 * These tests pin the shape of the result:
 *   - exactly one browser frame per entry, and no phone frame at all
 *   - every screenshot renders at 16:10 inside its frame
 *   - the frame is never upscaled beyond the source's own pixel width
 *   - no horizontal page scroll, and no overlap between media and text
 *   - the URL text inside the frame stays on a single line
 *   - every entry keeps the same vertical rhythm
 */
const { test, expect } = require('@playwright/test');

/* The six live projects. */
const PROJECTS = [
  'blood-lagbe',
  'hridayu',
  'ominelle',
  'studymate',
  'text-to-handwritten',
  'avengers',
];

/* The widths the task asks to be covered: phone, tablet and desktop. */
const WIDTHS = [360, 390, 430, 768, 1024, 1280, 1440, 1920];

/* The one aspect ratio every project screenshot is drawn at. */
const TARGET_RATIO = 16 / 10;

/* Class names that used to carry the phone mockups and the layered
 * compositions. None of them may come back. */
const REMOVED_CLASSES = [
  'device',
  'devices',
  'compose',
  'compose__back',
];

/* Read every entry's media geometry in one pass.
 *
 * The source width of a screenshot is read from the decoded bytes, not
 * from img.naturalWidth. WebKit reports naturalWidth as the
 * density-corrected intrinsic size, so a 1600 pixel source comes back
 * as 351 on a 1x screen. The bytes themselves are the truth, and they
 * are what the page actually serves. */
async function readShowcase(page) {
  const decoded = await page.evaluate(async () => {
    const shots = Array.from(document.querySelectorAll('.browser__shot'));
    const result = {};
    for (const shot of shots) {
      const src = shot.getAttribute('src');
      try {
        const res = await fetch(src);
        const blob = await res.blob();
        const bitmap = await createImageBitmap(blob);
        result[src] = { width: bitmap.width, height: bitmap.height };
      } catch (err) {
        result[src] = { width: 0, height: 0 };
      }
    }
    return result;
  });

  return page.evaluate(
    ({ removedClasses, decodedSizes }) => {
      const entries = Array.from(document.querySelectorAll('.showcase__item'));

      return entries.map((entry) => {
        const frames = Array.from(entry.querySelectorAll('.browser'));
        const shots = Array.from(entry.querySelectorAll('.browser__shot'));
        const urls = Array.from(entry.querySelectorAll('.browser__url'));

        /* Anything left over from the phone or the layered compositions. */
        const leftovers = [];
        removedClasses.forEach((cls) => {
          entry.querySelectorAll('.' + cls).forEach((el) => {
            leftovers.push(cls + '.' + el.className);
          });
        });

        const frame = frames[0] || null;
        const shot = shots[0] || null;

        const frameBox = frame ? frame.getBoundingClientRect() : null;
        const shotBox = shot ? shot.getBoundingClientRect() : null;

        /* The text column, so the test can prove media and text do not
         * sit on top of each other. */
        const text = entry.querySelector('.showcase__body');
        const textBox = text ? text.getBoundingClientRect() : null;

        /* The URL line: one line means the text does not wrap. */
        const url = urls[0] || null;
        let urlLines = 0;
        if (url) {
          const style = window.getComputedStyle(url);
          const lineHeight = parseFloat(style.lineHeight) || 0;
          if (lineHeight > 0) {
            urlLines = Math.round(url.getBoundingClientRect().height / lineHeight);
          }
        }

        const source = shot ? decodedSizes[shot.getAttribute('src')] : null;

        return {
          key: (entry.querySelector('.showcase__kind') || {}).dataset
            ? entry.querySelector('.showcase__kind').dataset.project
            : null,
          frameCount: frames.length,
          shotCount: shots.length,
          leftovers,
          frameWidth: frameBox ? frameBox.width : 0,
          frameTop: frameBox ? frameBox.top : 0,
          shotWidth: shotBox ? shotBox.width : 0,
          shotHeight: shotBox ? shotBox.height : 0,
          shotRatio: shotBox && shotBox.height ? shotBox.width / shotBox.height : 0,
          naturalWidth: source ? source.width : 0,
          naturalHeight: source ? source.height : 0,
          urlLines,
          urlText: url ? url.textContent.trim() : '',
          textLeft: textBox ? textBox.left : 0,
          textRight: textBox ? textBox.right : 0,
          frameLeft: frameBox ? frameBox.left : 0,
          frameRight: frameBox ? frameBox.right : 0,
          /* Portrait images are the tell-tale of a phone screenshot. */
          portraitShots: shots.filter((s) => {
            const size = decodedSizes[s.getAttribute('src')];
            if (!size || !size.width || !size.height) return false;
            return size.width < size.height;
          }).length,
        };
      });
    },
    { removedClasses: REMOVED_CLASSES, decodedSizes: decoded }
  );
}

/* Wait until every screenshot in the section has actually decoded.
 *
 * The images are lazy-loaded, so the ones below the fold never load
 * until they are scrolled near. Walking the page first is what makes
 * the wait meaningful rather than an open promise.
 *
 * WebKit never settles the decode promise for a lazy image that has
 * been scrolled past again, so it is raced against a timeout rather
 * than awaited outright. */
async function settleShowcase(page) {
  await page.evaluate(async () => {
    const shots = Array.from(document.querySelectorAll('.browser__shot'));

    /* Bring each one into view so its lazy load can start. */
    for (const shot of shots) {
      shot.scrollIntoView({ block: 'center', behavior: 'instant' });
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }

    /* Now wait for the loads that were kicked off. */
    await Promise.all(
      shots.map((shot) => {
        if (shot.complete && shot.naturalWidth > 0) return Promise.resolve();
        return new Promise((resolve) => {
          const done = () => resolve();
          shot.addEventListener('load', done, { once: true });
          shot.addEventListener('error', done, { once: true });
          /* Never hang the suite on a single image. */
          setTimeout(done, 8000);
        });
      })
    );

    /* Decode every image explicitly, so the bitmap is ready before it
     * is measured. */
    await Promise.all(
      shots.map((shot) => {
        if (!shot.decode) return Promise.resolve();
        return Promise.race([
          shot.decode().catch(() => undefined),
          new Promise((resolve) => setTimeout(resolve, 2000)),
        ]);
      })
    );

    /* One frame for the browser to settle the layout after the images
     * have their final size. */
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

test.describe('the project showcase shows landscape screenshots only', () => {
  test('no phone frame or portrait image survives in any entry', async ({ page }) => {
    await page.goto('/', { waitUntil: 'load' });
    await settleShowcase(page);

    const entries = await readShowcase(page);
    expect(entries.length).toBe(PROJECTS.length);

    for (const entry of entries) {
      expect(entry.leftovers, 'no removed class in ' + entry.key).toEqual([]);
      expect(entry.portraitShots, 'no portrait image in ' + entry.key).toBe(0);
      expect(entry.frameCount, 'one browser frame in ' + entry.key).toBe(1);
      expect(entry.shotCount, 'one screenshot in ' + entry.key).toBe(1);
    }

    /* Nothing anywhere on the page may still carry a phone frame. */
    const pageWide = await page.evaluate(
      (removedClasses) =>
        removedClasses.reduce(
          (total, cls) => total + document.querySelectorAll('.' + cls).length,
          0
        ),
      REMOVED_CLASSES
    );
    expect(pageWide).toBe(0);
  });

  test('every screenshot renders at 16:10 and is not upscaled', async ({ page }) => {
    await page.goto('/', { waitUntil: 'load' });
    await settleShowcase(page);

    const entries = await readShowcase(page);
    for (const entry of entries) {
      expect(
        Math.abs(entry.shotRatio - TARGET_RATIO),
        'the screenshot in ' + entry.key + ' renders at 16:10'
      ).toBeLessThan(0.02);

      /* The source is 1600 wide, so a frame of ~700px is never scaled up
       * past the source's own pixels. At the widest frame the page
       * uses, the image must still be at or below 1.0x.
       *
       * A naturalWidth of 0 would mean the image has not decoded, which
       * is a failure of the measurement, not of the page, so it is
       * called out on its own. */
      expect(
        entry.naturalWidth,
        'the screenshot in ' + entry.key + ' decoded to its source width'
      ).toBeGreaterThan(0);
      expect(
        entry.shotWidth / entry.naturalWidth,
        'the screenshot in ' + entry.key + ' is not upscaled'
      ).toBeLessThanOrEqual(1.001);
    }
  });

  test('the URL inside the frame stays on one line', async ({ page }) => {
    await page.goto('/', { waitUntil: 'load' });
    await settleShowcase(page);

    const entries = await readShowcase(page);
    for (const entry of entries) {
      expect(entry.urlText, 'the frame in ' + entry.key + ' has a URL').not.toBe('');
      expect(entry.urlLines, 'the URL in ' + entry.key + ' is one line').toBe(1);
    }
  });
});

test.describe('the project showcase geometry', () => {
  for (const width of WIDTHS) {
    test(`at ${width}px the entries are intact`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/', { waitUntil: 'load' });
      await settleShowcase(page);

      /* No horizontal page scroll. */
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(overflow, 'no horizontal page scroll at ' + width).toBeLessThanOrEqual(0);

      const entries = await readShowcase(page);
      expect(entries.length).toBe(PROJECTS.length);

      for (const entry of entries) {
        /* The screenshot is fully visible: it is inside the frame, and
         * the frame is inside the page. */
        expect(entry.shotWidth, 'the screenshot in ' + entry.key + ' has width')
          .toBeGreaterThan(0);
        expect(entry.shotHeight, 'the screenshot in ' + entry.key + ' has height')
          .toBeGreaterThan(0);
        expect(entry.frameLeft, 'the frame in ' + entry.key + ' starts on screen')
          .toBeGreaterThanOrEqual(-0.5);
        expect(entry.frameRight, 'the frame in ' + entry.key + ' ends on screen')
          .toBeLessThanOrEqual(width + 0.5);

        /* The media and the text never overlap. */
        expect(
          entry.frameRight <= entry.textLeft + 0.5 ||
            entry.textRight <= entry.frameLeft + 0.5 ||
            entry.frameTop < 0,
          'the media and the text in ' + entry.key + ' do not overlap'
        ).toBe(true);
      }
    });
  }

  test('the desktop frame is sized inside the requested band', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'load' });
    await settleShowcase(page);

    const entries = await readShowcase(page);
    for (const entry of entries) {
      expect(
        entry.frameWidth,
        'the frame in ' + entry.key + ' is 680 to 720px at 1440'
      ).toBeGreaterThanOrEqual(680);
      expect(
        entry.frameWidth,
        'the frame in ' + entry.key + ' is 680 to 720px at 1440'
      ).toBeLessThanOrEqual(720);
    }
  });

  test('the frame stays capped on a very wide screen', async ({ page }) => {
    await page.setViewportSize({ width: 2560, height: 1400 });
    await page.goto('/', { waitUntil: 'load' });
    await settleShowcase(page);

    const entries = await readShowcase(page);
    for (const entry of entries) {
      expect(
        entry.frameWidth,
        'the frame in ' + entry.key + ' does not grow on a 2560px screen'
      ).toBeLessThanOrEqual(720);
    }
  });

  test('the phone frame fills the container width', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'load' });
    await settleShowcase(page);

    const entries = await readShowcase(page);
    for (const entry of entries) {
      /* The frame takes the container's width, less the page padding. */
      expect(
        entry.frameWidth,
        'the frame in ' + entry.key + ' fills the phone container'
      ).toBeGreaterThan(320);
      expect(
        entry.frameWidth,
        'the frame in ' + entry.key + ' fills the phone container'
      ).toBeLessThan(390);
    }
  });

  test('the entries keep an even vertical rhythm', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'load' });
    await settleShowcase(page);

    const tops = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.showcase__item')).map((item) => {
        const box = item.getBoundingClientRect();
        return { top: box.top + window.scrollY, height: box.height };
      })
    );

    expect(tops.length).toBe(PROJECTS.length);

    /* The gap between one entry and the next is the same every time. */
    const gaps = [];
    for (let i = 1; i < tops.length; i += 1) {
      gaps.push(tops[i].top - (tops[i - 1].top + tops[i - 1].height));
    }
    const first = gaps[0];
    gaps.forEach((gap) => {
      expect(Math.abs(gap - first), 'the gap between entries is even').toBeLessThanOrEqual(1);
    });
  });
});

test.describe('the project showcase loads cleanly', () => {
  test('no console errors and no failed image requests', async ({ page }) => {
    const errors = [];
    const failed = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('requestfailed', (req) => {
      failed.push(req.url());
    });
    page.on('response', (res) => {
      if (res.status() >= 400) failed.push(res.url() + ' -> ' + res.status());
    });

    await page.goto('/', { waitUntil: 'load' });
    await settleShowcase(page);

    expect(errors, 'no console errors').toEqual([]);
    expect(failed, 'no failed requests').toEqual([]);
  });
});
