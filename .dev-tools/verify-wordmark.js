/* Check that the header wordmark's accessible name matches what it shows.
 *
 * The wordmark used to carry `aria-label="Hrithik — home"`, which named
 * something the visitor cannot see on the page. A label that does not
 * match the visible text is a WCAG 2.5.3 failure, and it is also the kind
 * of thing a screen reader user notices straight away: the button says
 * one thing and reads another.
 *
 * The visible text is set in uppercase by a stylesheet rule, and a CSS
 * `text-transform` does not change the accessible name, so the two are
 * compared case-insensitively.
 *
 * Run: node .dev-tools/verify-wordmark.js
 */
const { launchBrowser, closeBrowser } = require('./browser');

const BASE = 'http://127.0.0.1:8899/';

let failures = 0;

function check(name, ok, detail) {
  console.log('  ' + (ok ? 'PASS' : 'FAIL') + '  ' + name + (detail ? '  [' + detail + ']' : ''));
  if (!ok) failures++;
}

(async () => {
  const browser = await launchBrowser();

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1350, height: 940 });
    await page.goto(BASE, { waitUntil: 'load' });
    await new Promise((r) => setTimeout(r, 900));

    const marks = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('.wordmark')).map((m) => ({
        visible: (m.innerText || '').replace(/\s+/g, ' ').trim(),
        accessible: (m.getAttribute('aria-label') || m.textContent || '')
          .replace(/\s+/g, ' ')
          .trim(),
        hasAriaLabel: m.hasAttribute('aria-label')
      }));
    });

    check('the page has a wordmark', marks.length > 0, marks.length + ' found');

    const header = marks[0];
    if (header) {
      /* `innerText` puts a space between two inline elements, so the
         wordmark reads "Hrithik . SOFTWARE ENGINEER" while its text
         content is "Hrithik. Software Engineer". They are the same
         string. The comparison drops the spaces and folds the case,
         which also covers the stylesheet's uppercase `text-transform` —
         that does not change the accessible name. */
      const normalise = (s) =>
        s.toLowerCase().replace(/\s+/g, '').replace(/[^\p{L}\p{N}]/gu, '');
      const visible = normalise(header.visible);
      const accessible = normalise(header.accessible);

      check(
        'the header wordmark has no overriding aria-label',
        !header.hasAriaLabel,
        header.hasAriaLabel ? 'aria-label="' + header.accessible + '"' : 'none'
      );

      check(
        "the header wordmark's accessible name matches the visible text",
        visible === accessible,
        'visible "' + header.visible + '" / accessible "' + header.accessible + '"'
      );

      check(
        'the header wordmark shows the name',
        visible.indexOf('hrithik') === 0,
        '"' + header.visible + '"'
      );

      check(
        'the header wordmark is not repeated',
        (header.visible.match(/hrithik/gi) || []).length === 1,
        (header.visible.match(/hrithik/gi) || []).length + ' occurrences'
      );
    }

    await page.close();
  } finally {
    await closeBrowser(browser);
  }

  console.log('');
  if (failures) {
    console.log(failures + ' WORDMARK CHECK(S) FAILED');
    process.exit(1);
  }
  console.log('ALL WORDMARK CHECKS PASSED');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
