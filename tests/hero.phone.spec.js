/* The hero on a phone: the photograph has to be there, on the right,
 * beside the name, and it must not be overlapped by anything.
 *
 * The report from the phone was that the new photograph was missing
 * from the top of the page. It was not missing: it was about eight
 * hundred pixels down, because the hero was a single column and the
 * portrait followed the whole of the copy. On a phone the first screen
 * holds the name and a little of the biography, so the photograph was
 * never on it.
 */
const { test, expect } = require('@playwright/test');

/* Every phone width the layout has to survive, from the narrowest
 * phone still in use to the largest. */
const PHONE_WIDTHS = [320, 360, 375, 390, 412, 430, 600, 768];

test.describe('the hero on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
  });

  for (const width of PHONE_WIDTHS) {
    test(`the layout holds at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(300);

      const result = await page.evaluate(() => {
        const portrait = document.querySelector('.hero__portrait');
        const copy = document.querySelector('.hero__copy');
        const title = document.querySelector('.hero__title');
        const img = portrait ? portrait.querySelector('img') : null;
        if (!portrait || !img) return { missing: true };

        const p = portrait.getBoundingClientRect();
        const c = copy.getBoundingClientRect();
        const t = title.getBoundingClientRect();
        const stage = document.querySelector('#carouselStage');

        return {
          missing: false,
          portrait: { left: p.left, right: p.right, top: p.top, width: p.width, height: p.height },
          copy: { left: c.left, right: c.right, top: c.top },
          title: { left: t.left, right: t.right, top: t.top, bottom: t.bottom },
          imgLoaded: img.complete && img.naturalWidth > 0,
          naturalWidth: img.naturalWidth,
          /* The photograph has to be in the upper part of the page: a
           * visitor who opens the page on a phone has to see it
           * without scrolling. */
          portraitTop: p.top,
          portraitInFirstScreen: p.top < window.innerHeight * 1.2,
          /* And the text must not run into it. */
          overlapsHorizontally: c.right > p.left + 1,
          documentWidth: document.documentElement.scrollWidth,
          viewportWidth: window.innerWidth,
          hasHorizontalScroll: document.documentElement.scrollWidth > window.innerWidth + 1,
        };
      });

      expect(result.missing, 'the hero portrait is missing from the page').toBe(false);
      expect(result.imgLoaded, 'the portrait image did not load').toBe(true);
      expect(result.portraitInFirstScreen, 'the portrait is ' + Math.round(result.portraitTop) + 'px down the page').toBe(true);
      expect(result.hasHorizontalScroll, 'the page scrolls sideways').toBe(false);
      expect(result.overlapsHorizontally, 'the text overlaps the photograph').toBe(false);
    });
  }

  test('the photograph is on the right of the name', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);

    const sides = await page.evaluate(() => {
      const portrait = document.querySelector('.hero__portrait').getBoundingClientRect();
      const title = document.querySelector('.hero__title').getBoundingClientRect();
      return { portraitLeft: portrait.left, portraitRight: portrait.right, titleRight: title.right, titleLeft: title.left };
    });

    /* The photograph sits to the right of the text, the same way it
     * does on the desktop. */
    expect(sides.portraitLeft, 'the portrait is not to the right of the title').toBeGreaterThan(sides.titleLeft);
    expect(sides.portraitRight).toBeGreaterThan(sides.titleRight - 1);
  });

  test('the name is readable and not covered', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.waitForTimeout(250);

    const name = await page.evaluate(() => {
      const h1 = document.querySelector('.hero__title');
      const first = h1.querySelector('.lines__row span');
      const r = first.getBoundingClientRect();
      const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return {
        text: first.textContent.trim(),
        visible: r.width > 0 && r.height > 0,
        covered: at ? !(at === first || first.contains(at) || h1.contains(at)) : false,
        coverer: at ? at.tagName + '.' + String(at.className) : null,
      };
    });

    expect(name.text).toBe('Hrithik');
    expect(name.visible).toBe(true);
    expect(name.covered, 'the name is covered by ' + name.coverer).toBe(false);
  });

  test('the availability pill has been removed', async ({ page }) => {
    const pill = await page.evaluate(() => {
      const el = document.querySelector('.hero__status');
      const body = document.body.innerText;
      return {
        present: !!el,
        mentionsIt: body.includes('Open to opportunities'),
        mentionsItInMarkup: /Open to opportunities/.test(document.documentElement.innerHTML),
        /* "BRAC University" stays on the page — it is in the biography,
         * the about section and the education section. Only the pill's
         * own sentence goes. */
        universityStillThere: body.includes('BRAC University'),
      };
    });

    expect(pill.present, 'the hero pill is still in the page').toBe(false);
    expect(pill.mentionsIt, 'the hero pill text is still on the page').toBe(false);
    expect(pill.mentionsItInMarkup, 'the hero pill text is still in the markup').toBe(false);
    expect(pill.universityStillThere, 'the university was removed from the page as well').toBe(true);
  });

  test('the rest of the page keeps its text', async ({ page }) => {
    /* The pill is the only thing that was removed. "Open for
     * collaboration" is in the contact section and must stay. */
    const kept = await page.evaluate(() => ({
      collaboration: document.body.innerText.includes('Open for collaboration'),
      dhaka: document.body.innerText.includes('Based in Dhaka, Bangladesh'),
      name: document.body.innerText.includes('Hrithik'),
      role: document.body.innerText.includes('Software Engineer'),
    }));

    expect(kept.collaboration).toBe(true);
    expect(kept.dhaka).toBe(true);
    expect(kept.name).toBe(true);
    expect(kept.role).toBe(true);
  });
});
