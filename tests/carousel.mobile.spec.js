/* The Projects carousel on a phone.
 *
 * The bug this file exists to catch
 * -------------------------------
 * On a phone the deck is a scrolling flex row. A flex item may shrink
 * below the width it asks for, and the default is `flex-shrink: 1`, so
 * six cards that each asked for 22rem inside a 390px scroller were
 * squeezed to about 170px each instead of overflowing and scrolling.
 *
 * The symptom was two narrow cards side by side, a description that
 * broke after two or three words, a screenshot cropped to a strip, a
 * stack line that wrapped over four lines, and cards of wildly
 * different heights.
 *
 * The desktop deck was never affected: there the cards are absolutely
 * positioned, so they are not flex items and nothing can shrink them.
 * These tests therefore pin the phone layout down at every width the
 * owner listed, and the desktop suite covers the deck as it was.
 */
const { test, expect } = require('@playwright/test');

/* The phone widths the owner asked for, plus the two ends of the
 * range so the fix is pinned at the boundaries too. */
const PHONE_WIDTHS = [320, 360, 375, 390, 412, 430];

const CAROUSEL = '#projectCarousel';

test.describe('the projects carousel on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    /* Bring the carousel into view, which also fires its reveal. */
    await page.locator(CAROUSEL).scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
  });

  for (const width of PHONE_WIDTHS) {
    test.describe(`at ${width} px`, () => {
      test.use({ viewport: { width, height: 844 } });

      test('the focused card is the width of the screen and the next one peeks', async ({ page }) => {
        const card = page.locator('.carousel__card[data-active="true"]').first();
        await expect(card).toBeVisible();

        const box = await card.boundingBox();
        expect(box, 'the focused card has a box').not.toBeNull();

        /* One card is the focus: between 78% and 90% of the viewport.
         * The band is deliberately wide, because the width is
         * `min(84vw, 360px)` and the cap takes over on a wide phone. */
        const asPercent = (box.width / width) * 100;
        expect(asPercent, `the card is ${asPercent.toFixed(1)}% of the screen`).toBeGreaterThanOrEqual(78);
        expect(asPercent, `the card is ${asPercent.toFixed(1)}% of the screen`).toBeLessThanOrEqual(90);

        /* The next card is partly visible, so it is obvious the row
         * scrolls. */
        const next = page.locator('.carousel__card').nth(1);
        const nextBox = await next.boundingBox();
        expect(nextBox, 'the next card has a box').not.toBeNull();
        expect(nextBox.x, 'the next card starts inside the screen').toBeLessThan(width);
        expect(nextBox.x + nextBox.width, 'the next card reaches the right edge').toBeGreaterThan(width);

        /* And the card before the focused one, when there is one. */
        const activeIndex = await page.evaluate(() =>
          Array.from(document.querySelectorAll('.carousel__card'))
            .findIndex((c) => c.getAttribute('data-active') === 'true')
        );
        if (activeIndex > 0) {
          const prevBox = await page.locator('.carousel__card').nth(activeIndex - 1).boundingBox();
          expect(prevBox.x + prevBox.width, 'the previous card reaches the left edge').toBeGreaterThan(0);
        }
      });

      test('the description is readable and is not clipped', async ({ page }) => {
        const text = page.locator('.carousel__card[data-active="true"] .pcard__text').first();
        await expect(text).toBeVisible();

        const info = await text.evaluate((el) => {
          const cs = getComputedStyle(el);
          return {
            size: parseFloat(cs.fontSize),
            lineHeight: parseFloat(cs.lineHeight),
            scrollHeight: el.scrollHeight,
            clientHeight: el.clientHeight,
            text: el.textContent.trim(),
          };
        });

        expect(info.size, 'the description is at least 14px').toBeGreaterThanOrEqual(14);
        expect(info.text.length, 'the description is not empty').toBeGreaterThan(10);
        expect(
          info.scrollHeight,
          `the description is clipped (${info.scrollHeight} > ${info.clientHeight})`
        ).toBeLessThanOrEqual(info.clientHeight + 1);
      });

      test('the stack line takes at most two lines', async ({ page }) => {
        const kind = page.locator('.carousel__card[data-active="true"] .pcard__kind').first();
        await expect(kind).toBeVisible();

        const info = await kind.evaluate((el) => {
          const cs = getComputedStyle(el);
          const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4;
          return {
            size: parseFloat(cs.fontSize),
            tracking: parseFloat(cs.letterSpacing) || 0,
            height: el.getBoundingClientRect().height,
            lineHeight: lh,
          };
        });

        const lines = Math.round(info.height / info.lineHeight);
        expect(lines, `the stack line is ${lines} lines tall`).toBeLessThanOrEqual(2);
        expect(info.size, 'the stack line is at least 11px').toBeGreaterThanOrEqual(11);
        /* The wide desktop tracking is what made the line wrap over
         * four lines on a phone. */
        expect(info.tracking, 'the stack line tracking is tight').toBeLessThanOrEqual(1);
      });

      test('every action button is a full tap target', async ({ page }) => {
        const buttons = page.locator('.carousel__card[data-active="true"] .pcard__foot .btn');
        const count = await buttons.count();
        expect(count, 'the card has its actions').toBeGreaterThan(0);

        for (let i = 0; i < count; i++) {
          const box = await buttons.nth(i).boundingBox();
          expect(box.height, `action ${i} is at least 44px tall`).toBeGreaterThanOrEqual(44);
          expect(box.width, `action ${i} is at least 44px wide`).toBeGreaterThanOrEqual(44);
        }
      });

      test('the cards in the row are all the same height', async ({ page }) => {
        const heights = await page.evaluate(() =>
          Array.from(document.querySelectorAll('.carousel__card'))
            .map((c) => Math.round(c.getBoundingClientRect().height))
        );
        expect(heights.length, 'there are cards').toBeGreaterThan(1);

        const min = Math.min(...heights);
        const max = Math.max(...heights);
        expect(max - min, `the card heights are ${min}..${max}`).toBeLessThanOrEqual(2);
      });

      test('the page does not scroll sideways', async ({ page }) => {
        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          inner: window.innerWidth,
        }));
        expect(
          overflow.scrollWidth,
          `the page is ${overflow.scrollWidth} wide in a ${overflow.inner} window`
        ).toBeLessThanOrEqual(overflow.inner + 1);
      });

      test('the arrows and the dots work and stay in sync', async ({ page }) => {
        const activeIndex = () =>
          page.evaluate(() =>
            Array.from(document.querySelectorAll('.carousel__card'))
              .findIndex((c) => c.getAttribute('data-active') === 'true')
          );

        const start = await activeIndex();
        expect(start, 'a card is active to begin with').toBeGreaterThanOrEqual(0);

        /* The next arrow moves one card along. */
        await page.locator('[data-carousel-next]').click();
        await page.waitForTimeout(500);
        expect(await activeIndex(), 'the next arrow moved the deck').toBe(start + 1);

        /* The previous arrow moves back. */
        await page.locator('[data-carousel-prev]').click();
        await page.waitForTimeout(500);
        expect(await activeIndex(), 'the previous arrow moved the deck back').toBe(start);

        /* Each dot jumps to its own card. */
        const dots = page.locator('#carouselDots .carousel__dot');
        const dotCount = await dots.count();
        expect(dotCount, 'there is a dot per project').toBeGreaterThan(1);

        await dots.nth(dotCount - 1).click();
        await page.waitForTimeout(500);
        expect(await activeIndex(), 'the last dot jumped to the last card').toBe(dotCount - 1);

        await dots.nth(0).click();
        await page.waitForTimeout(500);
        expect(await activeIndex(), 'the first dot jumped back to the first card').toBe(0);
      });

      test('the controls are reachable and nothing covers them', async ({ page }) => {
        for (const sel of ['[data-carousel-prev]', '[data-carousel-next]', '#carouselDots .carousel__dot']) {
          const el = page.locator(sel).first();
          await expect(el, `${sel} is visible`).toBeVisible();

          const hit = await el.evaluate((node) => {
            const r = node.getBoundingClientRect();
            const top = node.ownerDocument.elementFromPoint(
              r.left + r.width / 2,
              r.top + r.height / 2
            );
            return {
              covered: !(node === top || node.contains(top)),
              w: r.width,
              h: r.height,
            };
          });
          expect(hit.covered, `${sel} is covered by something else`).toBe(false);
          expect(hit.h, `${sel} is at least 44px tall`).toBeGreaterThanOrEqual(44);
        }

        /* The two arrows and the dots share one row, so the next arrow
         * is never pushed below the dots. */
        const rows = await page.evaluate(() => {
          const prev = document.querySelector('[data-carousel-prev]').getBoundingClientRect();
          const next = document.querySelector('[data-carousel-next]').getBoundingClientRect();
          const dots = document.querySelector('#carouselDots').getBoundingClientRect();
          return { prevTop: prev.top, nextTop: next.top, dotsTop: dots.top,
                   dotsRight: dots.right, nextLeft: next.left };
        });
        expect(Math.abs(rows.prevTop - rows.nextTop), 'the arrows share a row').toBeLessThanOrEqual(2);
        expect(Math.abs(rows.dotsTop - rows.nextTop), 'the dots share the row').toBeLessThanOrEqual(2);
        expect(rows.dotsRight, 'the dots do not run under the next arrow')
          .toBeLessThanOrEqual(rows.nextLeft + 1);
      });

      test('the carousel raises no console errors', async ({ page }) => {
        const errors = [];
        page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
        page.on('pageerror', (e) => errors.push(String(e)));

        await page.reload({ waitUntil: 'load' });
        await page.locator(CAROUSEL).scrollIntoViewIfNeeded();
        await page.locator('[data-carousel-next]').click();
        await page.waitForTimeout(300);
        await page.locator('[data-carousel-next]').click();
        await page.waitForTimeout(300);

        expect(errors, errors.join(' | ')).toEqual([]);
      });
    });
  }
});
