/* The tests that run on a phone, in WebKit, with a real touch screen.
 *
 * WebKit is the engine every iOS browser uses, including the in-app
 * browsers on Facebook, Instagram and LinkedIn. Those browsers are
 * where the carousel controls were reported not to work, so these are
 * the tests that would have caught it.
 *
 * Everything here is a real gesture: `tap()` goes through the touch
 * pipeline, the same as a finger on the glass. Nothing is simulated by
 * dispatching a synthetic click.
 */
const { test, expect } = require('@playwright/test');

/* The index of the card the deck is showing. */
async function activeIndex(page) {
  return page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.carousel__card'));
    return cards.findIndex((c) => c.getAttribute('data-active') === 'true');
  });
}

/* Which dot is marked as current. */
async function activeDot(page) {
  return page.evaluate(() => {
    const dots = Array.from(document.querySelectorAll('.carousel__dot'));
    return dots.findIndex((d) => d.getAttribute('aria-current') === 'true');
  });
}

test.describe('carousel on a phone', () => {
  test.beforeEach(async ({ page }) => {
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.consoleErrors = errors;

    await page.goto('/', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
  });

  test('the next arrow moves the deck one card at a time', async ({ page }) => {
    const next = page.locator('[data-carousel-next]');
    await next.scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);

    const start = await activeIndex(page);
    expect(start).toBe(0);

    for (let i = 1; i <= 3; i++) {
      await next.tap();
      await page.waitForTimeout(450);
      expect(await activeIndex(page)).toBe(i);
      expect(await activeDot(page)).toBe(i);
    }
  });

  test('the previous arrow moves the deck back', async ({ page }) => {
    const next = page.locator('[data-carousel-next]');
    const prev = page.locator('[data-carousel-prev]');
    await next.scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);

    await next.tap();
    await next.tap();
    await page.waitForTimeout(450);
    expect(await activeIndex(page)).toBe(2);

    await prev.tap();
    await page.waitForTimeout(450);
    expect(await activeIndex(page)).toBe(1);
    expect(await activeDot(page)).toBe(1);
  });

  test('each dot jumps to its matching card', async ({ page }) => {
    const dots = page.locator('.carousel__dot');
    const count = await dots.count();
    expect(count).toBeGreaterThan(1);

    await dots.first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);

    for (let i = count - 1; i >= 0; i--) {
      await dots.nth(i).tap();
      await page.waitForTimeout(450);
      expect(await activeIndex(page)).toBe(i);
      expect(await activeDot(page)).toBe(i);
    }
  });

  test('nothing covers the controls', async ({ page }) => {
    const controls = page.locator('.carousel__controls');
    await controls.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);

    const targets = [
      page.locator('[data-carousel-prev]'),
      page.locator('[data-carousel-next]'),
    ];
    const dots = page.locator('.carousel__dot');
    const dotCount = await dots.count();
    for (let i = 0; i < dotCount; i++) targets.push(dots.nth(i));

    for (const target of targets) {
      const hit = await target.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) {
          return { offscreen: true };
        }
        const at = document.elementFromPoint(x, y);
        return {
          offscreen: false,
          isControl: !!at && (at === el || el.contains(at)),
          blocker: at ? at.tagName + '.' + String(at.className).split(' ').slice(0, 2).join('.') : null,
        };
      });
      expect(hit.offscreen, 'the control is off screen').toBe(false);
      expect(hit.isControl, 'the tap lands on ' + hit.blocker).toBe(true);
    }
  });

  test('the controls are big enough to tap', async ({ page }) => {
    await page.locator('.carousel__controls').scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);

    for (const selector of ['[data-carousel-prev]', '[data-carousel-next]']) {
      const box = await page.locator(selector).boundingBox();
      expect(box.width, selector + ' width').toBeGreaterThanOrEqual(44);
      expect(box.height, selector + ' height').toBeGreaterThanOrEqual(44);
    }
  });

  test('the descriptions are not cut off', async ({ page }) => {
    await page.locator('.carousel__stage').scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);

    const clipped = await page.evaluate(() => {
      const out = [];
      for (const card of document.querySelectorAll('.carousel__card')) {
        const text = card.querySelector('.pcard__text');
        if (!text) continue;
        /* The description has to be fully visible: nothing may be
         * hidden from it, and it has to end above the buttons. */
        const style = getComputedStyle(text);
        const clippedBox = style.overflow === 'hidden' && text.scrollHeight > text.clientHeight + 1;
        const masked = style.maskImage && style.maskImage !== 'none';
        const foot = card.querySelector('.pcard__foot');
        const overlapsFoot = foot ? text.getBoundingClientRect().bottom > foot.getBoundingClientRect().top + 1 : false;
        if (clippedBox || masked || overlapsFoot) {
          out.push({
            title: (card.querySelector('.pcard__title') || {}).textContent,
            clippedBox, masked, overlapsFoot,
            scrollHeight: text.scrollHeight,
            clientHeight: text.clientHeight,
          });
        }
      }
      return out;
    });

    expect(clipped, JSON.stringify(clipped, null, 2)).toEqual([]);
  });

  test('the buttons sit below the description', async ({ page }) => {
    await page.locator('.carousel__stage').scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);

    const overlaps = await page.evaluate(() => {
      const out = [];
      for (const card of document.querySelectorAll('.carousel__card')) {
        const text = card.querySelector('.pcard__text');
        const foot = card.querySelector('.pcard__foot');
        if (!text || !foot) continue;
        const t = text.getBoundingClientRect();
        const f = foot.getBoundingClientRect();
        if (t.bottom > f.top + 1) {
          out.push({ title: (card.querySelector('.pcard__title') || {}).textContent, textBottom: Math.round(t.bottom), footTop: Math.round(f.top) });
        }
      }
      return out;
    });

    expect(overlaps, JSON.stringify(overlaps, null, 2)).toEqual([]);
  });

  test('there are no console errors', async ({ page }) => {
    expect(page.consoleErrors).toEqual([]);
  });
});
