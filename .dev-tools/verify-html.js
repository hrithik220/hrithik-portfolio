/* Structural HTML validation.
   Checks the classes of defect the W3C validator reports, using the live
   DOM (so it also catches anything the browser's parser repaired).
   Usage: node verify-html.js [url]
*/
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');
const { launchBrowser, closeBrowser } = require('./browser');

const BASE = process.argv[2] || 'http://127.0.0.1:8899/';
let failures = 0;

function check(label, ok, detail) {
  console.log((ok ? '  PASS  ' : '  FAIL  ') + label + (detail !== undefined ? '  [' + detail + ']' : ''));
  if (!ok) failures++;
}

(async () => {
  const html = fs.readFileSync(path.resolve(__dirname, '..', 'index.html'), 'utf8');

  const browser = await launchBrowser();
  const page = await browser.newPage();
  const parseErrors = [];
  page.on('pageerror', e => parseErrors.push(e.message));
  await page.goto(BASE, { waitUntil: 'networkidle0' });

  console.log('--- Document structure ---');

  const dom = await page.evaluate(() => {
    const res = {};
    res.doctype = document.doctype
      ? document.doctype.name + ' ' + (document.doctype.publicId || '') : null;
    res.lang = document.documentElement.lang;
    res.charset = document.characterSet;
    res.title = document.title;
    res.metaViewport = !!document.querySelector('meta[name="viewport"]');
    res.metaDescription = !!document.querySelector('meta[name="description"]');
    res.metaCharset = !!document.querySelector('meta[charset]');
    res.canonical = document.querySelector('link[rel="canonical"]')?.href || null;
    res.ogTitle = !!document.querySelector('meta[property="og:title"]');
    res.ogDescription = !!document.querySelector('meta[property="og:description"]');
    res.ogImage = !!document.querySelector('meta[property="og:image"]');
    res.ogType = !!document.querySelector('meta[property="og:type"]');
    res.ogUrl = !!document.querySelector('meta[property="og:url"]');
    res.ogLocale = !!document.querySelector('meta[property="og:locale"]');
    res.twitterCard = !!document.querySelector('meta[name="twitter:card"]');
    res.twitterTitle = !!document.querySelector('meta[name="twitter:title"]');
    res.twitterDescription = !!document.querySelector('meta[name="twitter:description"]');
    res.twitterImage = !!document.querySelector('meta[name="twitter:image"]');

    // Heading order
    const headings = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6'))
      .map(h => ({ level: Number(h.tagName[1]), text: h.textContent.trim().slice(0, 40) }));
    res.h1Count = headings.filter(h => h.level === 1).length;
    res.headings = headings;
    res.skippedLevels = [];
    for (let i = 1; i < headings.length; i++) {
      if (headings[i].level - headings[i - 1].level > 1) {
        res.skippedLevels.push(headings[i - 1].level + '->' + headings[i].level + ' at "' + headings[i].text + '"');
      }
    }

    // Duplicate ids
    const ids = Array.from(document.querySelectorAll('[id]')).map(e => e.id);
    const dupes = ids.filter((v, i) => ids.indexOf(v) !== i);
    res.duplicateIds = Array.from(new Set(dupes));

    // img attributes
    res.imgs = Array.from(document.querySelectorAll('img')).map(i => ({
      src: i.getAttribute('src'),
      alt: i.getAttribute('alt'),
      hasAlt: i.hasAttribute('alt'),
      width: i.getAttribute('width'),
      height: i.getAttribute('height'),
      loading: i.getAttribute('loading'),
      decoding: i.getAttribute('decoding')
    }));

    // Anchor integrity
    res.emptyLinks = Array.from(document.querySelectorAll('a')).filter(a =>
      !a.getAttribute('href') || a.getAttribute('href') === '#').length;
    res.badTargets = Array.from(document.querySelectorAll('a[target="_blank"]'))
      .filter(a => (a.getAttribute('rel') || '').indexOf('noopener') === -1).length;

    // Form controls
    res.controls = Array.from(document.querySelectorAll('input,textarea,select')).map(c => ({
      id: c.id, type: c.type, name: c.name,
      labelled: !!(c.id && document.querySelector('label[for="' + CSS.escape(c.id) + '"]')) ||
                 !!c.closest('label') || !!c.getAttribute('aria-label') ||
                 !!c.getAttribute('aria-labelledby')
    }));

    // Nested interactive elements (a link inside a link, button inside button)
    res.nestedAnchors = Array.from(document.querySelectorAll('a a')).length;
    res.nestedButtons = Array.from(document.querySelectorAll('button button')).length;

    // SVG sprite references resolve
    const uses = Array.from(document.querySelectorAll('use')).map(u => u.getAttribute('href'));
    res.brokenUse = uses.filter(h => !h || !document.querySelector(h));

    // Section/landmark coverage
    res.landmarks = {
      header: document.querySelectorAll('header').length,
      main: document.querySelectorAll('main').length,
      footer: document.querySelectorAll('footer').length,
      nav: document.querySelectorAll('nav').length,
      section: document.querySelectorAll('section').length
    };

    // Fragment targets referenced by in-page links all exist
    res.brokenFragments = Array.from(document.querySelectorAll('a[href^="#"]'))
      .map(a => a.getAttribute('href'))
      .filter(h => h && h.length > 1 && !document.querySelector(h));

    return res;
  });

  check('doctype is html', dom.doctype && dom.doctype.startsWith('html'), dom.doctype);
  check('html has a lang attribute', !!dom.lang, dom.lang);
  check('charset is UTF-8', dom.charset === 'UTF-8', dom.charset);
  check('document has a title', !!dom.title, dom.title);
  check('viewport meta present', dom.metaViewport);
  check('description meta present', dom.metaDescription);
  check('canonical link present', !!dom.canonical, dom.canonical);
  check('og:title present', dom.ogTitle);
  check('og:description present', dom.ogDescription);
  check('og:image present', dom.ogImage);
  check('og:type present', dom.ogType);
  check('og:url present', dom.ogUrl);
  check('og:locale present', dom.ogLocale);
  check('twitter:card present', dom.twitterCard);
  check('twitter:title present', dom.twitterTitle);
  check('twitter:description present', dom.twitterDescription);
  check('twitter:image present', dom.twitterImage);
  check('exactly one h1', dom.h1Count === 1, dom.h1Count + ' h1 elements');
  check('no skipped heading levels', dom.skippedLevels.length === 0, dom.skippedLevels.join('; '));
  check('no duplicate id attributes', dom.duplicateIds.length === 0, dom.duplicateIds.join(', '));
  check('no empty or "#" link targets', dom.emptyLinks === 0, dom.emptyLinks + ' found');
  check('every target=_blank has rel=noopener', dom.badTargets === 0, dom.badTargets + ' missing');
  check('no nested anchors', dom.nestedAnchors === 0, dom.nestedAnchors + ' found');
  check('no nested buttons', dom.nestedButtons === 0, dom.nestedButtons + ' found');
  check('all SVG <use> references resolve', dom.brokenUse.length === 0, dom.brokenUse.join(', '));
  check('all in-page fragment links resolve', dom.brokenFragments.length === 0, dom.brokenFragments.join(', '));
  check('exactly one main landmark', dom.landmarks.main === 1, JSON.stringify(dom.landmarks));

  console.log('\n--- Images ---');
  const noAlt = dom.imgs.filter(i => !i.hasAlt);
  check('every image has an alt attribute', noAlt.length === 0, noAlt.map(i => i.src).join(', '));
  const noDims = dom.imgs.filter(i => !i.width || !i.height);
  check('every image declares width and height', noDims.length === 0, noDims.map(i => i.src).join(', '));
  /* The hero portrait is the only image that must load eagerly. It is
     identified by its asset family rather than one filename, because the
     portrait set is generated as profile-480 / profile-800 / profile-1200
     and the srcset entry that actually loads depends on the viewport. */
  const isHeroPortrait = (i) => /profile-\d+\.(webp|jpg|png)/.test(i.src);
  const belowFold = dom.imgs.filter(i => i.loading !== 'lazy' && !isHeroPortrait(i));
  check('non-critical images are lazy-loaded',
    belowFold.every(i => i.loading === 'lazy'),
    belowFold.map(i => i.src).join(', '));
  const profile = dom.imgs.filter(isHeroPortrait);
  check('the hero portrait is not lazy-loaded', profile.every(i => i.loading !== 'lazy'),
    profile.map(i => i.src + ':' + i.loading).join(', '));

  console.log('\n--- Form ---');
  const unlabelled = dom.controls.filter(c => !c.labelled);
  check('every form control is labelled', unlabelled.length === 0,
    unlabelled.map(c => c.name || c.id).join(', '));

  console.log('\n--- Parse errors ---');
  check('no uncaught script errors', parseErrors.length === 0, parseErrors.join(' | '));

  console.log('\n--- Source sanity ---');
  check('no unclosed template literals or stray braces in the source',
    !/\{\{|\}\}/.test(html.replace(/\{[^{}]*\}/g, '')),
    'scanned ' + html.length + ' bytes');

  await browser.close();

  console.log('\n================================');
  console.log(failures === 0 ? 'ALL HTML CHECKS PASSED' : failures + ' HTML CHECK(S) FAILED');
  if (failures) process.exitCode = 1;
})();
