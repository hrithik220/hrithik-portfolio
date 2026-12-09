/* The project facts must be the same everywhere they appear.
 *
 * The carousel card and the detailed entry below it used to carry
 * their own copy, and they disagreed: the card said Ominelle was a
 * clothing brand built with Next.js, the entry said it was a jewellery
 * storefront built with HTML and CSS. A visitor scrolling the page
 * could read both and see two different projects.
 *
 * Both now read from one record in assets/js/projects.js, so the two
 * cannot drift apart. These tests check that the shared facts really
 * are shared, and that the record matches the owner's own material.
 */
const { test, expect } = require('@playwright/test');

/* The six live projects. `stack` is the one technology list, written
 * the same way in the card and in the entry. */
const PROJECTS = [
  { key: 'blood-lagbe', title: 'Blood Lagbe' },
  { key: 'hridayu', title: 'Hridayu' },
  { key: 'ominelle', title: 'Ominelle' },
  { key: 'studymate', title: 'StudyMate+' },
  { key: 'text-to-handwritten', title: 'Text to Handwritten' },
  { key: 'avengers', title: 'Avengers Health Monitor' },
];

/* Facts that are stated in the owner's own material — the original
 * site, a project README, or the project's own deployed bundle. A
 * technology that is not traceable to one of these must not appear. */
const OWNER_FACTS = {
  ominelle: ['jewellery', 'e-commerce'],
  'text-to-handwritten': ['handwriting'],
  studymate: ['flashcard', 'quiz', 'focus'],
  avengers: ['health'],
  hridayu: ['cardiac'],
  'blood-lagbe': ['blood'],
};

test.describe('the project facts', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/', { waitUntil: 'load' });
  });

  test('the card and the entry show the same title and stack', async ({
    page,
  }) => {
    const pairs = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.carousel__card'));
      const entries = Array.from(document.querySelectorAll('.showcase__item'));

      const read = (root) => ({
        title: (root.querySelector('.pcard__title, .showcase__title') || {})
          .textContent,
        stack: (root.querySelector('.pcard__kind, .showcase__kind') || {})
          .textContent,
      });

      const cardByTitle = {};
      cards.forEach((c) => {
        const r = read(c);
        cardByTitle[r.title.trim()] = r;
      });

      return entries.map((e) => {
        const r = read(e);
        const card = cardByTitle[r.title.trim()];
        return {
          title: r.title.trim(),
          cardFound: !!card,
          entryStack: r.stack.replace(/\s+/g, ' ').trim(),
          cardStack: card ? card.stack.replace(/\s+/g, ' ').trim() : null,
        };
      });
    });

    expect(pairs.length).toBe(PROJECTS.length);

    for (const p of pairs) {
      expect(p.cardFound, `${p.title}: the card exists`).toBe(true);
      expect(
        p.entryStack,
        `${p.title}: the card and the entry name the same stack`
      ).toBe(p.cardStack);
    }
  });

  test('the stack line names no technology the owner did not use', async ({
    page,
  }) => {
    /* These are the technologies that were removed because nothing in
     * the owner's own material mentions them. */
    const removed = [
      'Next.js',
      'TypeScript',
      'Zustand',
      'Firebase',
      'Chart.js',
      'PyTorch',
      'Docker',
      'Express',
      'Pandas',
      'scikit-learn',
    ];

    const stacks = await page.evaluate(() =>
      Array.from(
        document.querySelectorAll(
          '.carousel__card .pcard__kind, .showcase__item .showcase__kind'
        )
      ).map((el) => el.textContent)
    );

    for (const stack of stacks) {
      for (const tech of removed) {
        expect(
          stack,
          `the stack line should not name ${tech}`
        ).not.toContain(tech);
      }
    }
  });

  test('the descriptions say what the owner says they do', async ({ page }) => {
    const texts = await page.evaluate(() => {
      const out = {};
      document.querySelectorAll('.carousel__card').forEach((card) => {
        const title = (card.querySelector('.pcard__title') || {}).textContent;
        const text = (card.querySelector('.pcard__text') || {}).textContent;
        if (title) out[title.trim()] = (text || '').toLowerCase();
      });
      return out;
    });

    const byTitle = {};
    for (const p of PROJECTS) byTitle[p.title] = p.key;

    for (const [title, key] of Object.entries(byTitle)) {
      const text = texts[title];
      expect(text, `${title}: the card has a description`).toBeTruthy();
      for (const fact of OWNER_FACTS[key]) {
        expect(
          text,
          `${title}: the description mentions "${fact}"`
        ).toContain(fact.toLowerCase());
      }
    }
  });

  test('the card descriptions are short enough to scan on a phone', async ({
    page,
  }) => {
    const lengths = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.carousel__card .pcard__text')).map(
        (el) => ({
          words: el.textContent.trim().split(/\s+/).filter(Boolean).length,
        })
      )
    );

    expect(lengths.length).toBe(PROJECTS.length);
    for (const l of lengths) {
      expect(l.words, 'a card description is at least 5 words').toBeGreaterThanOrEqual(5);
      expect(l.words, 'a card description is at most 22 words').toBeLessThanOrEqual(22);
    }
  });

  test('the detailed entries are short enough to scan on a phone', async ({
    page,
  }) => {
    const lengths = await page.evaluate(() =>
      Array.from(
        document.querySelectorAll('.showcase__item .showcase__problem')
      ).map((el) => ({
        words: el.textContent.trim().split(/\s+/).filter(Boolean).length,
      }))
    );

    expect(lengths.length).toBe(PROJECTS.length);
    for (const l of lengths) {
      expect(l.words, 'an entry description is at least 5 words').toBeGreaterThanOrEqual(5);
      expect(l.words, 'an entry description is at most 22 words').toBeLessThanOrEqual(22);
    }
  });

  test('the catalogue project descriptions are short enough to scan on a phone', async ({
    page,
  }) => {
    const lengths = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.project__desc')).map((el) => ({
        words: el.textContent.trim().split(/\s+/).filter(Boolean).length,
      }))
    );

    expect(lengths.length, 'the catalogue has project descriptions').toBeGreaterThan(0);
    for (const l of lengths) {
      expect(l.words, 'a catalogue description is at least 5 words').toBeGreaterThanOrEqual(5);
      expect(l.words, 'a catalogue description is at most 22 words').toBeLessThanOrEqual(22);
    }
  });

  test('the about text is short enough to skim', async ({ page }) => {
    const words = await page.evaluate(() => {
      const prose = document.querySelector('.about__prose');
      if (!prose) return -1;
      return prose.textContent.trim().split(/\s+/).filter(Boolean).length;
    });

    expect(words, 'the about prose is there').toBeGreaterThan(0);
    expect(words, `the about text is ${words} words`).toBeLessThanOrEqual(90);
  });

  test('the about section keeps its headings and its remaining paragraphs', async ({ page }) => {
    /* Two paragraphs were removed from the about section at the owner's
     * request. The headings, the italic statement, the thesis paragraph
     * and the stat row all stay exactly as they were. */
    const about = await page.evaluate(() => {
      const sec = document.getElementById('about');
      return {
        eyebrow: (sec.querySelector('.section-head .eyebrow') || {}).textContent || '',
        title: (sec.querySelector('.section-head__title') || {}).textContent || '',
        statement: (sec.querySelector('.about__statement') || {}).textContent || '',        paragraphs: Array.from(sec.querySelectorAll('.prose p')).map((p) =>
          p.textContent.trim()
        ),
        metrics: sec.querySelectorAll('.metrics .count').length,
        links: Array.from(sec.querySelectorAll('a')).map((a) => a.getAttribute('href')),
        hasNote: !!sec.querySelector('.section-head__note'),
      };
    });

    expect(about.eyebrow.trim(), 'the section label stays').toBe('01 — About');
    expect(about.title.trim(), 'the large heading stays').toBe(
      'An engineer who prefers working systems to working demos.'
    );
    /* The italic statement is split by an <em> in the markup, so the
     * text is compared with the whitespace collapsed. */
    expect(
      about.statement.replace(/\s+/g, ' ').replace(/\s+\./g, '.').trim(),
      'the italic statement stays'
    ).toBe(
      'My strongest work sits at the seam between software architecture and the domain it serves.'
    );

    /* The two removed paragraphs are gone. */
    expect(about.hasNote, 'the removed side note is gone').toBe(false);
    for (const p of about.paragraphs) {
      expect(p, 'the removed first paragraph is gone').not.toContain(
        "Most of my work starts as a course requirement"
      );
      expect(p, 'the removed second paragraph is gone').not.toContain(
        'I build full-stack platforms such as'
      );
    }

    /* The thesis paragraph stays word for word. The paragraph is
     * wrapped across lines in the markup, so the whitespace is
     * collapsed before it is compared. */
    const thesis = about.paragraphs
      .map((p) => p.replace(/\s+/g, ' ').trim())
      .find((p) => p.includes('thesis'));
    expect(thesis, 'the thesis paragraph stays').toBeTruthy();
    expect(thesis).toContain('sequence-aware deep learning model for cardiac MRI');
    expect(thesis).toContain('EfficientNetB0 backbone with BiLSTM, BiGRU and attention heads');
    expect(thesis).toContain('Grad-CAM');
    expect(thesis).toContain('Arduino firmware for a sorting bin and a poultry-monitoring system');

    /* The stat row stays. The only link the about section carried was the
     * Blood Lagbe anchor inside the paragraph that was removed, so the
     * section now has no links of its own. */
    expect(about.metrics, 'the stat row keeps its four numbers').toBe(4);
    expect(
      about.links,
      'the removed paragraph took the only link with it'
    ).toEqual([]);
  });

  test('the about spacing reads as intentional', async ({ page }) => {
    /* The two paragraphs that were removed leave a gap behind them if
     * the heading and the italic statement are not spaced properly.
     * The gap between the statement and the paragraph that follows it
     * has to look deliberate at every width. */
    const widths = [320, 390, 430, 600, 768, 1024, 1440, 1920];

    for (const width of widths) {
      await page.setViewportSize({ width, height: width <= 430 ? 844 : 900 });
      await page.waitForTimeout(200);

      const gaps = await page.evaluate(() => {
        const sec = document.getElementById('about');
        const title = sec.querySelector('.section-head__title');
        const statement = sec.querySelector('.about__statement');
        const firstP = sec.querySelector('.prose p');
        const head = sec.querySelector('.section-head');
        if (!title || !statement || !firstP || !head) return null;
        const r = (el) => el.getBoundingClientRect();
        return {
          titleToStatement: Math.round(r(statement).top - r(title).bottom),
          statementToPara: Math.round(r(firstP).top - r(statement).bottom),
          headToStatement: Math.round(r(statement).top - r(head).bottom),
        };
      });

      expect(gaps, `the about section is laid out at ${width}px`).not.toBeNull();
      expect(
        gaps.statementToPara,
        `at ${width}px the statement and the paragraph are ${gaps.statementToPara}px apart`
      ).toBeGreaterThanOrEqual(12);
      expect(
        gaps.statementToPara,
        `at ${width}px the statement and the paragraph are not jammed together`
      ).toBeLessThanOrEqual(40);
      expect(
        gaps.titleToStatement,
        `at ${width}px the heading and the statement are ${gaps.titleToStatement}px apart`
      ).toBeGreaterThanOrEqual(16);
      expect(
        gaps.titleToStatement,
        `at ${width}px there is no empty gap between the heading and the statement`
      ).toBeLessThanOrEqual(80);
    }
  });

  test('the descriptions are not cut off on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);

    const clipped = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.carousel__card .pcard__text'))
        .map((el) => ({
          text: el.textContent.trim().slice(0, 40),
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
        }))
        .filter((r) => r.scrollHeight > r.clientHeight + 1)
    );

    expect(clipped).toEqual([]);
  });

  test('one record drives every place a project is shown', async ({ page }) => {
    /* The record is the source of truth. The markup carries the same
     * words so the page still reads without JavaScript, and the script
     * overwrites it, so if the two ever disagree the record wins and
     * the page shows the record. */
    const applied = await page.evaluate(() => {
      const records = window.PROJECTS || [];
      const card = document.querySelector('.carousel__card .pcard__text');
      const record = records.find(
        (r) => r.key === card.closest('[data-project]').getAttribute('data-project')
      );
      return {
        hasRecords: records.length,
        cardText: card.textContent.replace(/\s+/g, ' ').trim(),
        recordCard: record ? record.card.replace(/\s+/g, ' ').trim() : null,
      };
    });

    expect(applied.hasRecords).toBe(PROJECTS.length);
    expect(applied.cardText).toBe(applied.recordCard);
  });

  test('the static copy says the same thing as the data source', async ({
    browser,
  }) => {
    /* The page carries the project copy twice: in the static HTML for
     * the reader without JavaScript, and in the data source for the
     * reader with it. The two have to say the same thing, or the page
     * changes its story depending on whether the script ran.
     *
     * This page is loaded with JavaScript switched off, so what is
     * read here is the static copy, and it is compared against the
     * data source the test already read. */
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width: 1440, height: 900 },
    });
    const noJs = await context.newPage();
    await noJs.goto('/');

    /* The canonical record, read with JavaScript running. */
    const contextWithJs = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const withJs = await contextWithJs.newPage();
    await withJs.goto('/');
    const canonical = await withJs.evaluate(() =>
      window.PROJECTS.map((p) => ({
        key: p.key,
        title: p.title,
        stack: p.stack,
        card: p.card.replace(/\s+/g, ' ').trim(),
        entry: p.entry.replace(/\s+/g, ' ').trim(),
      }))
    );
    await contextWithJs.close();

    const staticCopy = await noJs.evaluate(() => {
      const cards = {};
      document.querySelectorAll('#projectCarousel .pcard').forEach((card) => {
        cards[card.getAttribute('data-project')] = {
          title: card.querySelector('.pcard__title').textContent.trim(),
          stack: card.querySelector('.pcard__kind').textContent.trim(),
          card: card.querySelector('.pcard__text').textContent.trim(),
        };
      });
      const entries = {};
      document.querySelectorAll('.showcase__item').forEach((item) => {
        const kind = item.querySelector('.showcase__kind');
        const key = kind.getAttribute('data-project');
        entries[key] = {
          title: item.querySelector('.showcase__title').textContent.trim(),
          stack: kind.textContent.trim(),
          entry: item.querySelector('.showcase__problem').textContent.trim(),
        };
      });
      return { cards, entries };
    });
    await context.close();
    expect(canonical.length).toBe(PROJECTS.length);
    for (const project of canonical) {
      const card = staticCopy.cards[project.key];
      expect(card, 'the static card for ' + project.key + ' exists').toBeTruthy();
      expect(card.title).toBe(project.title);
      expect(card.stack).toBe(project.stack);
      expect(card.card.replace(/\s+/g, ' ')).toBe(project.card);
      const entry = staticCopy.entries[project.key];
      expect(entry, 'the static entry for ' + project.key + ' exists').toBeTruthy();
      expect(entry.title).toBe(project.title);
      expect(entry.stack).toBe(project.stack);
      expect(entry.entry.replace(/\s+/g, ' ')).toBe(project.entry);
    }
  });
});
