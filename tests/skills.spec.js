/* The skills section: eleven rows, three subject groups, no overlap.
 *
 * The section used to be a tall stack — a long column of bars on the
 * left and every subject chip on the right, which on a phone was a
 * wall of text several screens long. It is now a compact grid of
 * grouped rows beside a set of collapsible subject groups.
 *
 * These tests check the things that are easy to break and hard to see:
 * a row losing its percentage, a label glued to its number, a chip
 * overlapping its neighbour, and the animation leaving the bars empty
 * when the page is read with motion turned off or with JavaScript
 * switched off entirely.
 */
const { test, expect } = require('@playwright/test');

/* The eleven skills, with the percentages the owner set. */
const SKILLS = [
  { label: 'HTML & CSS', pct: 88 },
  { label: 'JavaScript', pct: 82 },
  { label: 'PHP', pct: 85 },
  { label: 'Python', pct: 88 },
  { label: 'C Programming', pct: 82 },
  { label: 'Java', pct: 80 },
  { label: 'Laravel', pct: 80 },
  { label: 'MySQL', pct: 78 },
  { label: 'Git & GitHub', pct: 83 },
  { label: 'Data Structures & Algo', pct: 90 },
  { label: 'Artificial Intelligence', pct: 87 },
];

/* The three groups, and how many subjects each one holds. */
const SUBJECT_GROUPS = [
  { label: 'Mathematics & Theory', count: 9 },
  { label: 'Core Computer Science', count: 11 },
  { label: 'Systems & Hardware', count: 10 },
];

test.describe('the skills section', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
  });

  test('every skill has a label, a percentage and a bar', async ({ page }) => {
    const rows = page.locator('#skillBars .bar');
    await expect(rows).toHaveCount(SKILLS.length);

    for (const skill of SKILLS) {
      /* The rows are found by their exact label rather than by a
       * substring, because "Java" is a substring of "JavaScript" and
       * would otherwise pick up the wrong row. */
      const row = rows
        .filter({ has: page.locator(`span:text-is("${skill.label}")`) })
        .first();
      await expect(row).toHaveCount(1);

      const label = await row.locator('span').first().innerText();
      expect(label.trim()).toBe(skill.label);

      const pct = await row.locator('span').nth(1).innerText();
      expect(pct.trim()).toBe(`${skill.pct}%`);

      const width = await row.locator('i > em').getAttribute('data-w');
      expect(Number(width)).toBe(skill.pct);

      await expect(row.locator('i')).toHaveCount(1);
    }
  });

  test('the label and the percentage share one line and do not touch', async ({
    page,
  }) => {
    const gaps = await page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll('#skillBars .bar'));
      return rows.map((row) => {
        const spans = row.querySelectorAll('span');
        const label = spans[0].getBoundingClientRect();
        const pct = spans[1].getBoundingClientRect();
        return {
          label: spans[0].textContent.trim(),
          /* The percentage sits to the right of the label, with a gap
           * between them. A negative gap means they overlap. */
          gap: Math.round(pct.left - label.right),
          sameRow: Math.abs(pct.top - label.top) < 12,
          pctRight: Math.round(pct.right),
          rowRight: Math.round(row.getBoundingClientRect().right),
        };
      });
    });

    for (const g of gaps) {
      expect(g.sameRow, `${g.label}: label and percentage share one line`).toBe(
        true
      );
      expect(g.gap, `${g.label}: percentage is clear of the label`).toBeGreaterThan(0);
      expect(g.pctRight, `${g.label}: percentage is inside the row`).toBeLessThanOrEqual(
        g.rowRight
      );
    }
  });

  test('the bar is drawn below the label, not over it', async ({ page }) => {
    const rows = await page.evaluate(() =>
      Array.from(document.querySelectorAll('#skillBars .bar')).map((row) => {
        const spans = row.querySelectorAll('span');
        const label = spans[0].getBoundingClientRect();
        const track = row.querySelector('i').getBoundingClientRect();
        return {
          label: spans[0].textContent.trim(),
          below: track.top >= label.bottom - 1,
          thin: track.height <= 6,
        };
      })
    );

    for (const r of rows) {
      expect(r.below, `${r.label}: the bar sits under the label`).toBe(true);
      expect(r.thin, `${r.label}: the bar is slim`).toBe(true);
    }
  });

  test('all three subject groups are present with their subjects', async ({
    page,
  }) => {
    const groups = page.locator('.subjects__group');
    await expect(groups).toHaveCount(SUBJECT_GROUPS.length);

    for (const group of SUBJECT_GROUPS) {
      const el = groups.filter({ hasText: group.label }).first();
      await expect(el).toHaveCount(1);
      await expect(el.locator('.subjects__items > span')).toHaveCount(
        group.count
      );
    }
  });

  test('every subject chip is readable and never overlaps another', async ({
    page,
  }) => {
    /* Each group is opened in turn, because a closed disclosure hides
     * its chips from the layout. */
    const overlaps = await page.evaluate(() => {
      const found = [];
      const groups = Array.from(document.querySelectorAll('.subjects__group'));
      groups.forEach((group) => {
        group.open = true;
      });
      const chips = Array.from(
        document.querySelectorAll('.subjects__items > span')
      );
      for (let i = 0; i < chips.length; i++) {
        for (let j = i + 1; j < chips.length; j++) {
          const a = chips[i].getBoundingClientRect();
          const b = chips[j].getBoundingClientRect();
          if (
            a.width === 0 ||
            b.width === 0 ||
            a.left < b.right - 0.5 &&
              b.left < a.right - 0.5 &&
              a.top < b.bottom - 0.5 &&
              b.top < a.bottom - 0.5
          ) {
            found.push(`${chips[i].textContent.trim()} / ${chips[j].textContent.trim()}`);
          }
        }
      }
      return found;
    });

    expect(overlaps).toEqual([]);
  });

  test('the section is much shorter than the long stack it replaced', async ({
    page,
  }) => {
    const heights = {};
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(250);
      heights[width] = await page.evaluate(() =>
        Math.round(document.querySelector('#skills').getBoundingClientRect().height)
      );
    }

    /* The old section was 4444px on a phone and 2349px on a desktop.
     * The new one has to be clearly shorter than that, or the work did
     * not achieve what it was for. */
    expect(heights[390]).toBeLessThan(2400);
    expect(heights[1440]).toBeLessThan(1400);
  });

  test('the bars fill once the section is on screen', async ({ page }) => {
    await page.locator('#skills').scrollIntoViewIfNeeded();
    await page.waitForTimeout(1400);

    const fills = await page.evaluate(() =>
      Array.from(document.querySelectorAll('#skillBars .bar')).map((row) => {
        const track = row.querySelector('i').getBoundingClientRect();
        const fill = row.querySelector('i > em').getBoundingClientRect();
        return {
          label: row.querySelector('span').textContent.trim(),
          ratio: track.width > 0 ? fill.width / track.width : 0,
          wanted: Number(row.querySelector('i > em').getAttribute('data-w')) / 100,
        };
      })
    );

    for (const f of fills) {
      expect(f.ratio, `${f.label}: the bar is filled`).toBeGreaterThan(0.7);
      expect(
        Math.abs(f.ratio - f.wanted),
        `${f.label}: the bar matches its percentage`
      ).toBeLessThan(0.06);
    }
  });

  test('the bars are filled straight away when motion is reduced', async ({
    browser,
  }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto('/', { waitUntil: 'load' });
    await page.locator('#skills').scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);

    const ratios = await page.evaluate(() =>
      Array.from(document.querySelectorAll('#skillBars .bar')).map((row) => {
        const track = row.querySelector('i').getBoundingClientRect();
        const fill = row.querySelector('i > em').getBoundingClientRect();
        return track.width > 0 ? fill.width / track.width : 0;
      })
    );

    for (const r of ratios) {
      expect(r).toBeGreaterThan(0.7);
    }

    await context.close();
  });

  test('the skills are readable without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/', { waitUntil: 'load' });

    /* The percentages are in the markup, so a visitor without
     * JavaScript still sees every value. */
    const texts = await page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll('#skillBars .bar'));
      return rows.map((row) => {
        const spans = row.querySelectorAll('span');
        return `${spans[0].textContent.trim()} ${spans[1].textContent.trim()}`;
      });
    });

    expect(texts.length).toBe(SKILLS.length);
    for (let i = 0; i < SKILLS.length; i++) {
      expect(texts[i]).toContain(SKILLS[i].label);
      expect(texts[i]).toContain(`${SKILLS[i].pct}%`);
    }

    /* The subject chips are still in the document. */
    const chips = await page.locator('.subjects__items > span').count();
    expect(chips).toBe(
      SUBJECT_GROUPS.reduce((n, g) => n + g.count, 0)
    );

    await context.close();
  });

  test('the section does not push the page sideways on a phone', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);

    const overflow = await page.evaluate(() => {
      const doc = document.documentElement;
      return doc.scrollWidth - doc.clientWidth;
    });

    expect(overflow).toBeLessThanOrEqual(0);
  });
});
