# Hrithik Silawat — Portfolio

Personal engineering portfolio for **Hrithik Silawat**, Computer Science & Engineering
undergraduate at BRAC University.

Live site: <https://hrithiksilawat.vercel.app/>

## What is here

A static, framework-free site — no build step, no framework, nothing to install before
it renders.

```
index.html              markup for every section
index.legacy.html.bak   the original page, kept for content comparison
assets/
  css/styles.css        design system: tokens, layout, components, motion, responsive rules
  css/showcase.css      product showcases: browser frames, phone mockups, layered compositions
  css/editorial.css     editorial layouts: hero proof band, about, skills index, contact panel
  css/background.css    the ambience layer: a faint monochrome dot grid and a single-hue vignette
  css/space.css         the cinematic space layer: starfield canvas, eclipse halo, glass surfaces
  css/space-components.css  glass buttons, portrait frame, the back-to-top control
  css/carousel.css      the tilted 3D project deck and its scroll-snap fallback
  css/all.css           the seven stylesheets above, concatenated - this is what the page loads
  fonts/                self-hosted web fonts (woff2, latin subset, variable)
  js/main.js            theme, navigation, scrollspy, motion engine, contact form
  js/space.js           the space engine and the carousel controller
  js/config.js          runtime configuration (the Web3Forms relay key)
  images/               optimised project, thesis and profile imagery
  images/projects/      genuine screenshots captured from the live project deployments
Hrithik-Dev-CV.pdf      résumé
vercel.json             static hosting config, cache, security headers and CSP
.dev-tools/             local verification scripts (not part of the deployed site)
```

### The stylesheet is built, not hand-written

`assets/css/all.css` is generated from the seven source stylesheets:

```bash
node .dev-tools/build-css.js
```

It concatenates them in cascade order and strips the comments, which is a third of the
file's size. The sources keep their comments; the shipped file does not need them. The
browser downloads and parses that file on every visit.

The build also guards the cascade: it refuses to run if `index.html` does not link
exactly one stylesheet, and the sources are always written in the same order they used
to be linked in.

Editing the seven sources and re-running the build is the workflow. Never edit
`all.css` by hand — the next build overwrites it.

### The fonts are self-hosted

The three typefaces live in `assets/fonts/` as woff2 files, latin subset, variable,
trimmed to the weight ranges the site actually uses:

| File | Faces | Size |
|---|---|---|
| `newsreader-var-latin.woff2` | Newsreader, roman, `wght 400..500` | 26.6 KB |
| `newsreader-var-italic-latin.woff2` | Newsreader, italic, `wght 400` | 61.8 KB |
| `inter-var-latin.woff2` | Inter, `wght 400..600` | 47.1 KB |
| `jetbrains-mono-var-latin.woff2` | JetBrains Mono, `wght 400..600` | 1.6 KB |

137 KB in total, served from this origin with no third-party request. They are declared
with `@font-face` and `font-display: swap` in `assets/css/styles.css`, alongside
metric-matched fallback faces, so the swap replaces the glyphs without moving
anything.

The Inter file is the current upstream release rather than an older build. The build
that was previously served drew its capital A with a 6% cap overshoot, so the A stood
taller than every other capital and every word beginning with an A read as though it
had a larger first letter. The current release draws the A level with the rest.
`.dev-tools/verify-images.js` measures the painted cap height of all 26 capitals and
fails the build if the A is drawn taller than its neighbours.

The fallback scales were re-measured against the new file with
`.dev-tools/tune-fallback.js`, which compares the rendered advance width of every text
node on the page, web font against fallback, and reports the median ratio for each
candidate scale. The median for Inter is now 1.001 at a `size-adjust` of 106%, and for
Newsreader 0.997 at 91%.

A median near 1.0 is not the same as identical wrapping, and it is worth being precise
about what the numbers do and do not promise. Inter and a metric-scaled Arial have
genuinely different letterform proportions, so for any given string one of the two
faces will fit a different number of words on a line. Measured across the whole page
at ten viewport widths, every candidate `size-adjust` leaves some paragraph wrapping
one line differently — that is a property of the two typefaces, not of the tuning.

What the tuning does buy is that the layout no longer *moves* when the swap happens.
The two places that used to move badly were fixed structurally rather than
arithmetically:

- The hero proof band was the third child of a two-column grid, so it landed in the
  copy column and each of its four cells was 139px wide. Two of the labels wrapped to
  three and four lines, and the fallback needed one line more than the web font, which
  grew the hero by 18px and pushed the whole page down. The band now spans both hero
  columns and its labels have a fixed `11rem` measure, chosen from the measured range
  where both faces agree on the line count.
- The contact panel was a two-column grid inside a two-column grid, which left the
  contact list 160px wide and the form 216px wide at 1440px. The form inputs were
  about 180px across and the email address broke across two lines. The panel is now a
  single column with the details and the form side by side beneath it.

`.dev-tools/verify-fonts.js` renders the page twice — once with the font files blocked
and once with them allowed — and asserts that the height and the position of the
representative elements are identical in both. The measured CLS across a normal load
is 0.0000.

## Sections

About · Projects · Research (B.Sc. thesis) · Embedded systems · Skills · Education ·
Certificates · Contact.

## The cinematic space layer

The hero is a near-black canvas with a drawn starfield, a large glowing eclipse halo
behind the portrait, and glass surfaces with a one-pixel light border and a soft inner
glow. The light theme is not an inversion: it keeps the same composition with a pale
canvas and pastel glows in place of the stars.

- **One canvas, one loop.** `assets/js/space.js` draws the starfield, the parallax
  depth and the cursor glow from a single `requestAnimationFrame`. The loop stops when
  the tab is hidden and when the hero has scrolled well out of view.
- **No layout reads in the loop.** The canvas backing store is sized on resize, not per
  frame, and reveals and the active-section tracker both use `IntersectionObserver`.
- **Particle budget.** About 90 stars on a phone, 220 on a laptop, up to 380 on a large
  desktop. The device pixel ratio is capped at 1.5 on a phone and 2 on a desktop.
- **The portrait** sits in a glass frame that leans a few degrees. The lean is removed
  on touch pointers and under `prefers-reduced-motion`.

### The project deck

The six live projects open with a tilted 3D deck: the active card sits flat in the
centre, its neighbours rotate in perspective and are cut off at the edges of the
page, and each card carries its own accent gradient, a tracked mono phase label and a
`Live` chip. One state variable (`--i` on the stage) drives the whole thing, so moving
the deck never triggers a layout.

The deck is driven by the previous and next buttons, the dots, the arrow keys, a mouse
drag, and a swipe. On a touch pointer — and on any viewport below 900px — it becomes a
native scroll-snap row instead, because a scrolling 3D track fights the gesture. The
full description of every project stays in the showcase below the deck; the deck is an
index of the six deployments, not a replacement for their write-ups.

## Projects

The six projects with a live deployment are presented twice: as the 3D deck above and
as editorial product showcases — browser frames, phone mockups and layered compositions
built from screenshots captured from the running sites — each row using a different
arrangement so the section reads as a curated product set rather than a uniform card
grid. The remaining eight source-only projects stay as refined catalogue cards below
them.

Every screenshot is a genuine capture from the corresponding live deployment. They are
all lazy-loaded, carry explicit dimensions so they reserve their space, and contribute
no bytes to the initial page load.

## Design

Editorial rather than template, inside a cinematic space frame. The dark theme is the
default experience; the light theme is a true inversion with its own token set, not a
filter over the dark one. Type pairs Newsreader (display) with Inter (UI) and JetBrains
Mono (technical labels).

**One neutral ink scale, one accent.** The accent is a muted indigo (`#3d5a9e` in light,
`#7e9ede` in dark), used only for links, active states, key numbers and small highlights.
The palette used to be a three-colour system — green for structure, gold for emphasis,
burnt orange for details — together with drifting colour forms behind the content. Those
have been removed: they read as a gaming landing page, they cost paint time, and a
colour shifting behind body text is a readability problem. The `--sun` and `--ember`
tokens remain as aliases of the accent so that the rules written against them keep
their hierarchy, but they no longer introduce a second or third hue. The six project
cards keep their individual classes and their accent gradient, now expressed in the one
hue at different depths rather than in six different colours.

In their place the ambience layer is a faint monochrome dot grid and a single-hue
vignette under 6% opacity, and it does not animate at all. The cinematic halo that
frames the hero is drawn in the accent hue as a wash rather than a ring: the earlier
hard-edged circle read as a drawn graphic, so both the canvas halo and the section
accent now fade back to transparent at the outer edge.

Every text colour in both themes is checked against WCAG AA by
`.dev-tools/verify-palette.js`, which walks all 475 visible text nodes, resolves the
colour each one is actually painted with and the background it sits on, and asserts the
ratio. The status colours are the one permitted exception to the single-accent rule:
a 6px green dot marks a live deployment, and an amber tone marks a prototype.

Responsive from 360px upward, with a proper drawer navigation and touch-sized controls
on small screens. Every control has a 44px minimum target, visible focus rings and a
keyboard route. All motion respects `prefers-reduced-motion`.

## Performance

The site is designed to be fast on a mid-range phone, so the expensive parts are
switched off rather than merely throttled.

### Lite mode

A device is treated as low-end when any of these is true:

- `navigator.hardwareConcurrency <= 4`
- `navigator.deviceMemory <= 4`
- `navigator.connection.saveData` is set
- a coarse pointer on a viewport below 900px

Under `prefers-reduced-motion` the site is also treated as lite.

In lite mode the drawn starfield is replaced by a static gradient wash, the tilt and
the parallax are removed, the deck becomes a scrolling row, and the scroll reveals
resolve immediately so no section is ever left invisible. The composition is
unchanged — only the movement is.

The decision is made in an inline script in the document head, before first paint, so
a low-end device never paints a starfield it is about to replace.

### Other budgets

- Only `transform` and `opacity` are animated. There is no animated `filter: blur()` or
  `box-shadow` over a large area.
- `will-change` is applied only where it is needed.
- At most three font families and four weights, loaded with `display: swap`.
- No new libraries were added. The site runs on vanilla JavaScript.

### The project deck

The deck on a wide screen is a 3D carousel: the cards are turned and scaled by their
distance from the centre, and the ones to the side fade back. The depth is the point of
it, and it is kept — but the fade was moved off the text.

Fading a card faded everything in it, so the project title on a card two steps to the
side was painted at 24% opacity. Composited against the page that measured 1.4:1, which
is not readable and is what an accessibility audit flags. The card body now paints an
opaque surface of its own, which `space.js` darkens or lightens as the card moves back,
and the fade applies to the screenshot panel alone. The text keeps its own colour at
full opacity on every card in the deck, so its contrast no longer depends on what
happens to be behind the card. Measured in both themes, the faded side cards now sit
at 5.5:1 or better, where they were at 1.9:1.

Two effects on the card were costing more than they were worth and were removed:

- The `backdrop-filter` blur. The card body is opaque and the visual panel is covered
  by the project screenshot, so the blurred backdrop was never visible. The browser
  sampled and blurred it for every visible card on every frame of the scroll anyway.
  On a laptop under a 4x CPU slowdown the page painted at 42 frames a second with the
  blur and 54 without it.
- The one-pixel inner highlight along the top edge of the card. An inset shadow inside
  a rounded, clipped box has to be masked and blended separately from the card's own
  background, and that work was repeated for every card on every frame. The outer drop
  shadow is kept — it is what lifts the card off the page, and it is a plain offset
  blur rather than a masked inner one.

`.dev-tools/verify-carousel-contrast.js` measures the composited result in both themes
and asserts that every visible card's text meets WCAG AA.

## Local development

```bash
npm install          # only needed for the verification scripts
npm run dev          # serves on http://127.0.0.1:8899
```

npm run verify              # runs all nine suites in sequence
npm run verify:responsive   # 8 viewports: overflow, images, overlap, tap targets
npm run verify:behaviour    # theme, drawer, scrollspy, motion, form, accessibility,
                            #   no-music, contact layout, carousel, lite mode
npm run verify:content      # project inventory, asset integrity, console and network
npm run verify:html         # document structure, metadata, headings, labels
npm run verify:regressions  # the three permanent regression checks
npm run verify:fonts        # self-hosted fonts, metric fallbacks, font-swap shift
npm run verify:images       # image ratios, skills rows, capital heights, lightbox
npm run verify:palette      # WCAG AA contrast, single-accent palette, no colour blobs
npm run verify:performance  # LCP, CLS, scroll frame rate, page weight
npm run capture             # screenshots of every section, both themes
node .dev-tools/audit-content-drift.js index.legacy.html.bak index.html
```

The checks run headless Chrome against a locally served copy and assert observable
behaviour rather than implementation details.

The drift audit compares the current page against `index.legacy.html.bak` and reports
anything the owner originally wrote that has gone missing, plus any claim the current
page adds that the original did not contain. The Web3Forms key is checked in
`assets/js/config.js`, where it actually lives, and only its length and prefix are
printed.

### Measured results

Measured on the current build at `1440x900` and `390x844` by
`.dev-tools/verify-performance.js`, on a warmed headless Chromium with the cache
disabled:

| Metric | Desktop | Mobile | Target |
|---|---|---|---|
| LCP | 564 ms | 604 ms | ≤ 2500 ms |
| FCP | 564 ms | 436 ms | — |
| CLS | 0.0002 | 0.0000 | ≤ 0.05 |
| Scroll frame rate | 60 fps | 60 fps | ≥ 55 fps |
| Total page weight | 1263 KB | 1263 KB | < 1500 KB |
| Initial payload | 430 KB (10 requests) | 430 KB (10 requests) | < 600 KB |
| Document size | ~102 KB | ~102 KB | — |

Across repeated runs the LCP reading lands between 496 ms and 740 ms on desktop and
between 488 ms and 664 ms on mobile. CLS stays at or below 0.0003 in every run after the
font-metric work below.

These are unthrottled local-server readings, taken against a warmed browser so the
figure reflects the page rather than Chromium's cold start. Screenshots are
lazy-loaded, so no project image is fetched during the initial load. The LCP reading
is captured before the scroll-through, because scrolling is a user interaction and
Chrome stops publishing contentful-paint entries after it.

### Throttled readings

Under a Lighthouse-style profile — 4× CPU slowdown, Slow 4G — the picture is much
worse, and it is the number that matters for a first-time visitor on a phone:

| Profile | Mobile LCP | Desktop LCP | CLS |
|---|---|---|---|
| Warm browser, 3 runs | 2571 ms avg (2708 ms median) | 2545 ms avg (2404 ms median) | 0.0000 / 0.0049 |
| Cold browser, 5 runs | 4065 ms avg | 4472 ms avg | 0.0000 |
| Warm browser, earlier runs | 2736–4228 ms | 3664–3868 ms | ~0.0000 |

The warm and cold figures differ because the cold figure includes Chromium's own
startup and connection setup on every repetition; the warm figure isolates the
page's cost from the browser's. Both are honest measurements of different things,
and both are reported here rather than only the flattering one.

Every lever that moved the throttled number was measured by A/B, not assumed:

- **Removing the Google Fonts stylesheet.** The single largest win. The `<noscript>`
  font link alone cost 684 ms of FCP (905 ms with it, 221 ms without). Preconnects
  cost a further 190 ms. There are no third-party font requests left at all.
- **Preloading the four font files made it worse.** Five interleaved repetitions per
  arm: mobile without preloads averaged 2440 ms LCP, with preloads 3244 ms. Desktop
  went from 2686 ms to 2988 ms. The preload links were removed. The `profile-720.webp`
  portrait preload was kept, because removing it showed no reliable benefit.
- **Consolidating seven stylesheets into one** roughly halved the CSS request chain
  and took FCP from an average of 992 ms to 501 ms in a like-for-like comparison.
- **A JS-injected Google Fonts stylesheet was tried and rejected** — it still cost
  roughly 490–540 ms of FCP, because the request lands on the critical path anyway.

`content-visibility: auto` improved FCP by about 280 ms in an experiment but was
**rejected**: it broke anchor navigation, and `#skills` and `#contact` landed at
permanently incorrect positions when opened by URL. The same test is now a permanent
regression check.

The remaining throttled cost is not the page's own JavaScript. Total script duration
measures around 99 ms; the rest is the network round-trip for the CSS and font files
under Slow 4G. That is why the CSS was consolidated and the fonts were moved onto
this origin — the remaining delay is transfer time, not execution time.

### Diagnostics

The scripts used to reach these numbers are kept in `.dev-tools/`:

| Script | What it answers |
|---|---|
| `verify-performance.js` | LCP, CLS, frame rate, payload, pass/fail per target |
| `verify-palette.js` | WCAG AA contrast in both themes, single-accent palette, no multi-hue gradients |
| `verify-regressions.js` | The three defects that were easy to reintroduce |
| `verify-fonts.js` | Self-hosted fonts: served, applied, no-JS, swap cost |
| `diag-throttled.js` | LCP under 4× CPU + Slow 4G, repeated on a warm browser |
| `diag-font-preload-ab.js` | A/B of the font preload set, interleaved repetitions |
| `diag-trace3.js` | Renderer and compositor trace, main-thread and compositor cost |
| `diag-writes.js` | Counts every DOM custom-property write during load |
| `diag-bisect-paint.js` | Isolates which document change moves first paint |
| `diag-font-links.js` | Times each font stylesheet variant against FCP |
| `build-css.js` | Regenerates `assets/css/all.css` from the seven sources |

These are verification tooling, not site code. They are excluded from the deployed
output and are safe to delete if the repository is trimmed, though keeping them makes
the performance claims reproducible.

### The three permanent regression checks

`verify-regressions.js` exists because three defects were found and fixed, and each
one is easy to reintroduce by accident:

1. **Horizontal overflow in the 401–440px band.** The compact-navigation breakpoint
   was 400px, so between 401px and 440px the drawer toggle and the nav shared a row
   and pushed the document wider than the viewport. The breakpoint is now 460px, and
   the responsive suite covers 401, 410, 412, 420, 430 and 440 explicitly.
2. **The first-visit music hint overlapping the carousel.** The hint belonged to the
   background music feature, which has since been removed. The check now asserts the
   hint is gone, and - in the general form the original defect really was - that no
   fixed or sticky overlay paints over a carousel card at any width.
3. **Anchor navigation landing in the wrong place.** A `content-visibility: auto`
   experiment improved FCP by about 280ms but sent `#skills` and `#contact` to
   permanently incorrect positions. It was rejected; the check now clicks every
   in-page anchor and asserts each target lands in view below the sticky header.

### The site works without JavaScript

The reveal engine hides content up front and restores it when an IntersectionObserver
fires. Without JavaScript that observer never runs, so the hidden state used to be
permanent — 44 elements were invisible, including the hero biography, every project
description and the drawer navigation.

The fix has two halves. `styles.css` holds every revealable element in its final,
visible state while the `no-js` class is on `<html>`, and an inline script in the
document head removes that class before the first paint. It has to happen there
rather than in `space.js`, which is deferred: removing the class after the first
paint re-hides the whole page for a frame and then reveals it again, a layout shift
of the entire document — measured at CLS 0.40 on desktop and 0.57 on mobile.

`verify-fonts.js` asserts that nothing is left invisible with scripting disabled.

### The font swap costs almost nothing

The self-hosted fonts arrive after the first paint, so the fallback paints first and
the real face replaces it. A plain fallback has different metrics from the web font,
and that swap reflows the page: with the original metric matching, 194 elements
changed height when the fonts swapped in.

The fix was measured, not guessed. The `size-adjust` values on the three fallback
faces were recalibrated against the rendered advance width of every text node on the
page, compared node by node against the real face:

| Face | Text nodes compared | `size-adjust` | Median ratio, web font to fallback |
|---|---|---|---|
| Inter | 395 | 107% | 1.001 |
| Newsreader | 40 | 91% | 0.997 |
| JetBrains Mono | 108 | 85.63% | 0.991 |

A median of 1.000 means the fallback's text is the same width as the web font's for
the typical string. The `ascent-override` and `descent-override` values were already
correct: every measured element had an identical line height in both states.

A median near 1.000 is not the same as identical wrapping, and the distinction
matters. Inter and a metric-scaled Arial have different letterform proportions, so
for any given string one of the two faces fits a different number of words on a
line. Measured across the page at ten viewport widths, every candidate `size-adjust`
leaves some paragraph wrapping one line differently. That is a property of the two
typefaces rather than of the tuning, and no global scale removes it.

What the tuning does buy is that the layout no longer *moves* when the swap happens.
The two places that used to move badly were fixed structurally rather than
arithmetically:

- The hero proof band was the third child of a two-column grid, so it landed in the
  copy column and each of its four cells was 139px wide. Two of the labels wrapped to
  three and four lines, and the fallback needed one line more than the web font, which
  grew the hero by 18px and pushed the whole page down. The band now spans both hero
  columns and its labels have a fixed `11rem` measure, chosen from the measured range
  where both faces agree on the line count.
- The contact panel was a two-column grid inside a two-column grid, which left the
  contact list 160px wide and the form 216px wide at 1440px. The form inputs were
  about 180px across and the email address broke across two lines. The panel is now a
  single column with the details and the form side by side beneath it.

`.dev-tools/verify-fonts.js` renders the page twice - once with the font files blocked
and once with them allowed - and asserts that the height and the position of the
representative elements are identical in both. The measured CLS across a normal load
is 0.0000.

The `ch` unit also had to go. `ch` is defined by the `0` glyph, and the fallback's
zero is wider than Inter's, so a `max-width` in `ch` resolved to a different value
in each state. Every such width was replaced with the `rem` equivalent of the width
the web font resolves it to.

## Deployment

The site is fully static. Connect the repository to Vercel and no build command is
required - `vercel.json` sets the cache rules, the security headers and a
Content-Security-Policy that allows only this origin plus the Web3Forms endpoint the
contact form posts to. See [DEPLOYMENT.md](DEPLOYMENT.md) for the preview-first workflow.

## Licence

MIT.
