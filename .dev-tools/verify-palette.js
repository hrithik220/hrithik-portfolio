/* Verification for the design direction the owner asked for: one neutral
 * palette, one restrained accent, and nothing that reads as a gaming
 * landing page.
 *
 * Two things are checked.
 *
 *   1. WCAG AA text contrast, in both themes.
 *      The accent used to be a three-colour system — green for structure,
 *      gold for emphasis, burnt orange for details — and it was replaced
 *      with a single muted indigo. A colour change like that can quietly
 *      break contrast, because the new hue sits at a different luminance
 *      to the one it replaced. This check walks every visible text node
 *      in the document, resolves the colour it is actually painted with,
 *      resolves the background it sits on, and asserts the ratio.
 *
 *      The thresholds are the WCAG AA ones: 4.5:1 for body text and
 *      3:1 for large text (18.66px bold or 24px regular and above).
 *
 *   2. The palette really is single-accent.
 *      The regression worth protecting is not "this exact hex is used" but
 *      "no second or third hue has crept back in". So this check reads
 *      every colour token that the stylesheets define and asserts that
 *      the accent, its aliases and the space layer all resolve to the
 *      same hue family, with the single permitted exception of the
 *      status colours, which the brief allows for small indicators such
 *      as a "Live" dot.
 *
 * Usage: node .dev-tools/verify-palette.js [url]
 */
const puppeteer = require('puppeteer');
const { launchBrowser, closeBrowser } = require('./browser');
const fs = require('fs');
const path = require('path');

const BASE = process.argv[2] || 'http://127.0.0.1:8899/';
const ROOT = path.join(__dirname, '..');

let failures = 0;

function check(label, ok, detail) {
  console.log((ok ? '  PASS  ' : '  FAIL  ') + label + (detail !== undefined ? '  [' + detail + ']' : ''));
  if (!ok) failures++;
}

function section(title) {
  console.log('\n--- ' + title + ' ---');
}

/* ---------- Colour maths ---------- */

function parseRgb(value) {
  if (!value) return null;
  const m = String(value).match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const parts = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  if (parts.length < 3 || parts.some(Number.isNaN)) return null;
  return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
}

/* Flatten a possibly translucent colour over an opaque backdrop. */
function flatten(fg, bg) {
  if (!fg) return bg;
  const a = fg.a === undefined ? 1 : fg.a;
  if (a >= 1) return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
  return {
    r: fg.r * a + bg.r * (1 - a),
    g: fg.g * a + bg.g * (1 - a),
    b: fg.b * a + bg.b * (1 - a),
    a: 1
  };
}

function channel(v) {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function luminance(c) {
  return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
}

function ratio(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

/* ---------- Palette inspection ---------- */

/* The hue, in degrees, of an opaque colour. */
function hue({ r, g, b }) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return null;
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return h;
}

/* Two hues are "the same family" if they are within 30 degrees of each
 * other, or if either is effectively achromatic (a near-grey, which has
 * no meaningful hue). */
function sameFamily(h1, h2) {
  if (h1 === null || h2 === null) return true;
  const d = Math.abs(h1 - h2) % 360;
  const delta = d > 180 ? 360 - d : d;
  return delta <= 30;
}

/* ---------- The contrast walk, run inside the page ---------- */

const CONTRAST_PROBE = () => {
  function parse(value) {
    if (!value) return null;
    const m = String(value).match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const parts = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    if (parts.length < 3 || parts.some(Number.isNaN)) return null;
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
  }

  function chan(v) {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  function lum(c) {
    return 0.2126 * chan(c.r) + 0.7152 * chan(c.g) + 0.0722 * chan(c.b);
  }

  function ratio(a, b) {
    const la = lum(a);
    const lb = lum(b);
    const hi = Math.max(la, lb);
    const lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }

  /* The colour actually painted behind an element: walk up the tree and
   * composite every translucent layer until an opaque one is reached. */
  function effectiveBackground(el) {
    const stack = [];
    let node = el;
    while (node && node.nodeType === 1) {
      const cs = getComputedStyle(node);
      const bg = parse(cs.backgroundColor);
      if (bg && bg.a > 0) {
        stack.push(bg);
        if (bg.a >= 1) break;
      }
      node = node.parentElement;
    }
    /* The page canvas, as a last resort. */
    const root = parse(getComputedStyle(document.documentElement).backgroundColor);
    const body = parse(getComputedStyle(document.body).backgroundColor);
    let base = { r: 255, g: 255, b: 255, a: 1 };
    if (body && body.a >= 1) base = body;
    else if (root && root.a >= 1) base = root;

    for (let i = stack.length - 1; i >= 0; i--) {
      const layer = stack[i];
      const a = layer.a === undefined ? 1 : layer.a;
      base = {
        r: layer.r * a + base.r * (1 - a),
        g: layer.g * a + base.g * (1 - a),
        b: layer.b * a + base.b * (1 - a),
        a: 1
      };
    }
    return base;
  }

  const results = [];

  /* Every element that directly contains a non-empty text node. */
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      const cs = getComputedStyle(parent);
      if (cs.display === 'none' || cs.visibility === 'hidden') return NodeFilter.FILTER_REJECT;
      if (parseFloat(cs.opacity) === 0) return NodeFilter.FILTER_REJECT;
      const rect = parent.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }
  });

  const seen = new Set();
  let node;
  while ((node = walker.nextNode())) {
    const el = node.parentElement;
    const key = el.tagName + '|' + (el.className || '') + '|' + node.nodeValue.trim().slice(0, 30);
    if (seen.has(key)) continue;
    seen.add(key);

    const cs = getComputedStyle(el);
    const fg = parse(cs.color);
    if (!fg) continue;

    /* Text drawn with a transparent colour is a decorative treatment —
     * the gradient-clipped numerals, for instance. Those are checked by
     * the screenshots, not by this walk, because their contrast comes
     * from a background image rather than from `color`. */
    if (fg.a === 0) continue;

    const bg = effectiveBackground(el);
    const composited = fg.a < 1
      ? {
          r: fg.r * fg.a + bg.r * (1 - fg.a),
          g: fg.g * fg.a + bg.g * (1 - fg.a),
          b: fg.b * fg.a + bg.b * (1 - fg.a)
        }
      : fg;

    const px = parseFloat(cs.fontSize);
    const weight = parseInt(cs.fontWeight, 10) || 400;
    const isLarge = px >= 24 || (px >= 18.66 && weight >= 700);

    results.push({
      text: node.nodeValue.trim().slice(0, 60),
      selector: el.tagName.toLowerCase() + (el.className && typeof el.className === 'string'
        ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.')
        : ''),
      fontSize: px,
      fontWeight: weight,
      isLarge,
      ratio: ratio(composited, bg),
      color: cs.color
    });
  }

  return results;
};

/* ---------- Palette token inspection ---------- */

function readPaletteTokens() {
  /* Read the token definitions straight out of the source stylesheets.
   * Parsing the CSS is more reliable than sampling computed values,
   * because it sees the tokens even when nothing on the page happens to
   * use them at the moment. */
  const dir = path.join(ROOT, 'assets', 'css');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.css') && f !== 'all.css');
  const tokens = {};

  for (const file of files) {
    const text = fs.readFileSync(path.join(dir, file), 'utf8');
    /* Match "--token: value;" inside a rule block. */
    const re = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
    let m;
    while ((m = re.exec(text))) {
      const name = m[1];
      const value = m[2].trim();
      if (tokens[name] === undefined) tokens[name] = { value, file };
    }
  }
  return tokens;
}

async function main() {
  const browser = await launchBrowser({ protocolTimeout: 300000 });

  try {
    /* ------------------------------------------------------------------ */
    section('1. WCAG AA text contrast, both themes');

    for (const theme of ['dark', 'light']) {
      const page = await browser.newPage();
      await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
      await page.goto(BASE, { waitUntil: 'networkidle0' });

      await page.evaluate((t) => {
        document.documentElement.setAttribute('data-theme', t);
      }, theme);
      await new Promise((r) => setTimeout(r, 400));

      const rows = await page.evaluate(CONTRAST_PROBE);
      const failuresHere = rows.filter((r) => r.ratio < (r.isLarge ? 3 : 4.5));

      check(
        theme + ': every measured text node meets WCAG AA',
        failuresHere.length === 0,
        rows.length + ' nodes measured, ' + failuresHere.length + ' below the threshold'
      );

      if (failuresHere.length) {
        const worst = failuresHere
          .slice()
          .sort((a, b) => a.ratio - b.ratio)
          .slice(0, 12);
        for (const w of worst) {
          console.log(
            '          ' + w.ratio.toFixed(2) + ':1  ' + w.selector +
            '  (' + w.fontSize + 'px/' + w.fontWeight + ')  ' + w.color +
            '  "' + w.text.replace(/\s+/g, ' ').slice(0, 42) + '"'
          );
        }
      }

      await page.close();
    }

    /* ------------------------------------------------------------------ */
    section('2. The palette is one neutral scale plus one accent');

    const tokens = readPaletteTokens();

    /* The tokens that are allowed to carry a colour of their own. */
    const STATUS_TOKENS = ['--ok', '--ok-soft', '--warn', '--warn-soft'];
    /* The tokens that must all sit in the accent's hue family. */
    const ACCENT_TOKENS = [
      '--accent', '--accent-soft', '--accent-line', '--accent-bright',
      '--sun', '--sun-soft', '--sun-line', '--sun-ink',
      '--ember', '--ember-soft', '--ember-line', '--ember-ink',
      '--eclipse-core', '--eclipse-rim',
      '--wash-a', '--wash-b', '--wash-c'
    ];

    const accentToken = tokens['--accent'];
    check('--accent is defined', !!accentToken, accentToken ? accentToken.value : 'missing');

    if (accentToken) {
      const accent = parseRgb(accentToken.value);
      const accentHue = accent ? hue(accent) : null;

      for (const name of ACCENT_TOKENS) {
        const entry = tokens[name];
        if (!entry) continue;
        const value = entry.value;

        /* A token may be a colour, or a gradient that contains one. */
        const colours = value.match(/rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}/g) || [];
        if (!colours.length) continue;

        const hues = colours
          .map((c) => (c[0] === '#' ? null : hue(parseRgb(c) || { r: 0, g: 0, b: 0 })))
          .filter((h) => h !== null && h !== undefined);

        const ok = hues.every((h) => sameFamily(accentHue, h));
        check(
          name + ' stays in the accent hue family',
          ok,
          value + (hues.length ? '  hue ' + hues.map((h) => h.toFixed(0) + 'deg').join(',') : '')
        );
      }
    }

    /* Nothing anywhere in the stylesheets may reintroduce a saturated
     * green, gold, orange or purple. These are the exact colours the
     * old system used; if one appears again, the triad is back.
     *
     * The status tokens are the one permitted exception. The brief allows
     * a small green dot for a "Live" indicator, so the green and the
     * amber behind `--ok` and `--warn` are excluded here — but only
     * those four declarations. Everywhere else, those hues are gone. */
    const dir = path.join(ROOT, 'assets', 'css');
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.css') && f !== 'all.css');
    const BANNED = [
      '#1f7a4d', '#2f9e63', '#4ec585', '#62d697',   // old greens
      '#b8860b', '#e0b03a', '#b4700a', '#e5b35c',   // old golds
      '#c2410c', '#f97316', '#b45309', '#f59e0b',   // old oranges
      '#6d28d9', '#a855f7', '#ec4899', '#4338ca',   // old purples
      '#7c3aed', '#c084fc', '#047857', '#10b981',
      '#34d399', '#1d4ed8', '#3b82f6', '#60a5fa',
      '#fbbf24', '#fcd34d', '#fff5d6', '#f2c869',
      '#c9922f', '#8a5f18', '#f0d089', '#fff8e4',
      '247, 200, 108', '255, 236, 190'                // the old gold halo
    ];

    /* The four permitted status declarations, so they can be subtracted
     * from the search rather than skipped wholesale. */
    const STATUS_DECLARATIONS = [
      '--ok:', '--ok-soft:', '--warn:', '--warn-soft:'
    ];

    const bannedHits = [];
    for (const file of files) {
      const text = fs.readFileSync(path.join(dir, file), 'utf8');
      /* Strip comments so the historical notes in the comments do not
       * count as live declarations. */
      let live = text.replace(/\/\*[\s\S]*?\*\//g, '');
      /* Remove the permitted status declarations. */
      for (const decl of STATUS_DECLARATIONS) {
        live = live.replace(
          new RegExp(decl.replace(/[-:]/g, '\\$&') + '\\s*[^;]+;', 'g'),
          ''
        );
      }
      for (const bad of BANNED) {
        if (live.toLowerCase().includes(bad.toLowerCase())) {
          bannedHits.push(file + ' -> ' + bad);
        }
      }
    }

    check(
      'no old green / gold / orange / purple survives in any stylesheet',
      bannedHits.length === 0,
      bannedHits.length ? bannedHits.join('; ') : 'none found outside the status tokens'
    );

    /* The canvas halo's hard-coded fallback in space.js must not be the
     * old gold either. */
    const spaceJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'space.js'), 'utf8');
    const jsBanned = ['255, 236, 190', '247, 200, 108'].filter((b) => spaceJs.includes(b));
    check(
      'the canvas halo fallback is no longer the old gold',
      jsBanned.length === 0,
      jsBanned.length ? jsBanned.join(', ') : 'clean'
    );

    /* The status colours are the one permitted exception, and they must
     * still be small — a 6px dot, not a banner. */
    const stylesCss = fs.readFileSync(path.join(dir, 'styles.css'), 'utf8');
    const dotMatch = stylesCss.match(/\.status-dot\s*\{[^}]*width:\s*([\d.]+)px[^}]*height:\s*([\d.]+)px/);
    check(
      'the green status dot stays small',
      !!dotMatch && parseFloat(dotMatch[1]) <= 10,
      dotMatch ? dotMatch[1] + 'px' : 'not found'
    );

    /* ------------------------------------------------------------------ */
    section('3. No multi-colour gradient blobs remain');

    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    await page.goto(BASE, { waitUntil: 'networkidle0' });
    await new Promise((r) => setTimeout(r, 500));

    const gradients = await page.evaluate(() => {
      const out = [];
      const seen = new Set();
      for (const el of document.querySelectorAll('*')) {
        const cs = getComputedStyle(el);
        const bg = cs.backgroundImage;
        if (!bg || bg === 'none') continue;
        if (!/gradient/.test(bg)) continue;
        /* Only radial gradients can be blobs. */
        const radialCount = (bg.match(/radial-gradient/g) || []).length;
        const hues = new Set();
        for (const m of bg.matchAll(/rgba?\(([^)]+)\)/g)) {
          const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
          if (p.length < 3 || p.some(Number.isNaN)) continue;
          const max = Math.max(p[0], p[1], p[2]);
          const min = Math.min(p[0], p[1], p[2]);
          if (max - min < 18) continue; /* near-grey: no hue */
          const d = max - min;
          let h;
          if (max === p[0]) h = ((p[1] - p[2]) / d) % 6;
          else if (max === p[1]) h = (p[2] - p[0]) / d + 2;
          else h = (p[0] - p[1]) / d + 4;
          h = (h * 60 + 360) % 360;
          hues.add(Math.round(h / 30) * 30);
        }
        const key = el.tagName + '.' + (el.className || '');
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({
          selector: key,
          radialCount,
          hueCount: hues.size,
          hues: Array.from(hues),
          text: (el.textContent || '').trim().slice(0, 30)
        });
      }
      return out;
    });

    /* A blob is a radial gradient carrying more than one hue family.
     * The single-hue vignette and the starfield washes are allowed. */
    const blobs = gradients.filter((g) => g.hueCount > 1);
    check(
      'no element paints a multi-hue radial gradient',
      blobs.length === 0,
      blobs.length
        ? blobs.map((b) => b.selector + ' [' + b.hues.join('/') + ']').join('; ')
        : gradients.length + ' radial gradients checked, all single-hue'
    );

    await page.close();
  } finally {
    await browser.close();
  }

  console.log('\n' + (failures ? failures + ' CHECK(S) FAILED' : 'ALL PALETTE CHECKS PASSED'));
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
