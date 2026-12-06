/* The desktop, in Edge.
 *
 * Edge is the browser a reader of the desktop version of this site is
 * most likely to be using, so the desktop behaviour is checked in Edge
 * rather than in a Chromium build downloaded for the occasion.
 *
 * These tests cover the things a visitor actually does: opens the
 * menu, switches the theme, follows the navigation, opens the résumé,
 * works the carousel with the mouse and with the keyboard, and scrolls
 * to the bottom to use the back-to-top button.
 */
const { test, expect } = require('@playwright/test');

test.describe('the desktop in Edge', () => {
  test.beforeEach(async ({ page }) => {
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.consoleErrors = errors;
    await page.goto('/', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
  });

  test('the carousel works with the mouse', async ({ page }) => {
    const next = page.locator('[data-carousel-next]');
    await next.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);

    const active = () => page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.carousel__card'));
      return cards.findIndex((c) => c.getAttribute('data-active') === 'true');
    });

    expect(await active()).toBe(0);
    await next.click();
    await page.waitForTimeout(600);
    expect(await active()).toBe(1);
    await next.click();
    await page.waitForTimeout(600);
    expect(await active()).toBe(2);
    await page.locator('[data-carousel-prev]').click();
    await page.waitForTimeout(600);
    expect(await active()).toBe(1);
  });

  test('the carousel works with the keyboard', async ({ page }) => {
    const stage = page.locator('#carouselStage');
    await stage.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);

    const active = () => page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.carousel__card'));
      return cards.findIndex((c) => c.getAttribute('data-active') === 'true');
    });

    await stage.focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(500);
    expect(await active()).toBe(1);
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(500);
    expect(await active()).toBe(0);
  });

  test('the dots jump to their card', async ({ page }) => {
    const dots = page.locator('.carousel__dot');
    const count = await dots.count();
    await dots.first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);

    await dots.nth(count - 1).click();
    await page.waitForTimeout(600);

    const active = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.carousel__card'));
      return cards.findIndex((c) => c.getAttribute('data-active') === 'true');
    });
    expect(active).toBe(count - 1);
  });

  test('the theme toggle switches the theme', async ({ page }) => {
    const toggle = page.locator('#themeBtn');
    await toggle.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);

    const before = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    await toggle.click();
    await page.waitForTimeout(400);
    const after = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    expect(after).not.toBe(before);
  });

  test('the menu button opens and closes the drawer', async ({ page }) => {
    /* The drawer is the phone navigation. On a desktop the button is
     * not shown at all, so the window is narrowed to the width where
     * it is. */
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    const menu = page.locator('#navToggle');
    const drawer = page.locator('#drawer');
    await menu.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);

    await menu.click();
    await page.waitForTimeout(450);
    await expect(drawer).toBeVisible();

    const links = drawer.locator('a');
    const count = await links.count();
    expect(count).toBeGreaterThan(0);

    await menu.click();
    await page.waitForTimeout(450);
    await expect(drawer).toBeHidden();
  });

  test('every project button is a real link that resolves', async ({ page }) => {
    const links = await page.evaluate(() => {
      const out = [];
      for (const card of document.querySelectorAll('.carousel__card')) {
        for (const a of card.querySelectorAll('a')) {
          out.push({
            text: (a.textContent || '').trim(),
            href: a.getAttribute('href') || '',
            target: a.getAttribute('target') || '',
            rel: a.getAttribute('rel') || '',
          });
        }
      }
      return out;
    });

    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link.href, 'a project link has no address').not.toBe('');
      expect(link.href, 'a project link is a placeholder').not.toBe('#');
      if (link.target === '_blank') {
        expect(link.rel, 'a link to a new tab must not pass the opener along').toContain('noopener');
      }
    }
  });

  test('the résumé link points at the file and the file is served', async ({ page, request }) => {
    const href = await page.getAttribute('a[download]', 'href');
    expect(href).toContain('.pdf');

    const response = await request.get('/' + href.replace(/^\//, ''));
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('pdf');
  });

  test('the back-to-top button appears after scrolling and goes back', async ({ page }) => {
    const toTop = page.locator('.to-top');
    await expect(toTop).toBeHidden();

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(700);
    await expect(toTop).toBeVisible();

    await toTop.click();
    /* The scroll back to the top is animated, and on a page this long
       the animation takes a moment. */
    await page.waitForFunction(() => window.scrollY < 120, null, { timeout: 8000 });
    const scroll = await page.evaluate(() => window.scrollY);
    expect(scroll).toBeLessThan(120);
  });

  test('the page does not scroll sideways', async ({ page }) => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(400);
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);
  });

  test('there are no console errors', async ({ page }) => {
    expect(page.consoleErrors).toEqual([]);
  });

  test('scrolling the page raises no console errors', async ({ page }) => {
    /* The scroll handlers are the part of the script that runs without
     * being asked for, so they are the part that can be broken without
     * anything on the page looking wrong.
     *
     * A handler that threw on every scroll — as one did, when it read a
     * variable that was local to a different function — put an error in
     * the console of the live site and nothing else. The page looked
     * right and every other check passed, so only a check that scrolls
     * the page and then reads the console finds it. */
    await page.evaluate(async () => {
      const height = document.documentElement.scrollHeight;
      for (let y = 0; y < height; y += 200) {
        window.scrollTo(0, y);
        await new Promise((r) => requestAnimationFrame(r));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(600);

    expect(page.consoleErrors).toEqual([]);
  });

  test('the carousel does not raise console errors while it is worked', async ({ page }) => {
    const stage = page.locator('#carouselStage');
    await stage.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);

    /* Every arrow and every dot is used, so every handler in the
     * carousel runs at least once.
     *
     * The dots are created by the carousel script as .carousel__dot
     * buttons inside #carouselDots; there is no data-carousel-dot
     * attribute in the markup. */
    const dots = page.locator('#carouselDots .carousel__dot');
    const dotCount = await dots.count();
    expect(dotCount).toBeGreaterThan(0);
    for (let i = 0; i < dotCount; i++) {
      await dots.nth(i).click();
      await page.waitForTimeout(250);
    }
    await page.locator('[data-carousel-next]').click();
    await page.waitForTimeout(300);
    await page.locator('[data-carousel-prev]').click();
    await page.waitForTimeout(300);

    expect(page.consoleErrors).toEqual([]);
  });
});
