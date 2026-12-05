# Hrithik Silawat — Portfolio

Personal engineering portfolio for **Hrithik Silawat**, Computer Science & Engineering
undergraduate at BRAC University.

Live site: <https://hrithiksilawat.vercel.app/>

## What is here

A static, framework-free site — no build step, no framework, nothing to install before
it renders.

```
index.html              markup for every section
assets/
  css/styles.css        design system: tokens, layout, components, motion, responsive rules
  css/showcase.css      product showcases: browser frames, phone mockups, layered compositions
  css/editorial.css     editorial layouts: hero proof band, about, skills index, contact panel
  css/background.css    ambient brand field: drifting green/gold/orange light behind the content
  js/main.js            theme, navigation, scrollspy, motion engine, contact form
  js/config.js          runtime configuration (Web3Forms relay key)
  images/               optimised project, thesis and profile imagery
  images/projects/      genuine screenshots captured from the live project deployments
Hrithik-Dev-CV.pdf      résumé
vercel.json             static hosting config, cache and security headers
.dev-tools/             local verification scripts (not part of the deployed site)
```

## Sections

About · Projects · Research (B.Sc. thesis) · Embedded systems · Skills · Education ·
Certificates · Contact.

## Projects

The six projects with a live deployment are presented as editorial product showcases —
browser frames, phone mockups and layered compositions built from screenshots captured
from the running sites — each row using a different arrangement so the section reads as
a curated product set rather than a uniform card grid. The remaining eight
source-only projects stay as refined catalogue cards below them.

Every screenshot is a genuine capture from the corresponding live deployment. They are
all lazy-loaded, carry explicit dimensions so they reserve their space, and contribute
no bytes to the initial page load.

## Design

Editorial rather than template. Warm off-white canvas, ink-black type, hairline rules
instead of heavy card chrome, and a restrained three-colour accent system — **green**
as the primary accent, **yellow** for secondary emphasis, **orange** for interactive
details and highlights. Type pairs Newsreader (display) with Inter (UI) and JetBrains
Mono (technical labels). The dark theme is a true inversion with its own token set — not
a filter over the light one.

Responsive from 360px upward, with a proper drawer navigation and touch-sized controls
on small screens. All motion respects `prefers-reduced-motion`.

## Motion

A single `IntersectionObserver` drives every scroll reveal, so no scroll handler reads
layout during scrolling. Elements animate on `transform` and `opacity` only, and the
portrait uses one passive scroll listener that writes transforms and skips offscreen
items. Count-up statistics animate only while visible. Parallax and the ambient
background glows are disabled on small, coarse-pointer devices and under
`prefers-reduced-motion`, where content renders in its final state instead.

## Local development

```bash
npm install          # only needed for the verification scripts
npm run dev          # serves on http://127.0.0.1:8899
```

## Verification

```bash
npm run verify              # runs all five suites in sequence
npm run verify:responsive   # 8 viewports: overflow, images, overlap, tap targets
npm run verify:behaviour    # theme, drawer, scrollspy, motion, form, accessibility
npm run verify:content      # project inventory, asset integrity, console and network
npm run verify:html         # document structure, metadata, headings, labels
npm run verify:performance  # LCP, CLS, scroll frame rate, page weight
npm run capture             # screenshots of every section, both themes
```

The checks run headless Chrome against a locally served copy and assert observable
behaviour rather than implementation details.

Measured on the committed export at `1440x900` and `390x844`:

| Metric | Desktop | Mobile | Target |
|---|---|---|---|
| LCP | 976–1600 ms | 352–496 ms | ≤ 2500 ms |
| CLS | 0.0000–0.0015 | 0.0000–0.0001 | ≤ 0.1 |
| Scroll frame rate | 60 fps | 60 fps | ≥ 55 fps |
| Initial payload | 564 KB | 564 KB | — |
| Full page weight | 1133 KB | 1133 KB | < 1500 KB |

Screenshots are lazy-loaded, so no project image is fetched during the initial load.
The LCP reading is captured before the scroll-through, because scrolling is a user
interaction and Chrome stops publishing contentful-paint entries after it.

## Deployment

The site is fully static. Connect the repository to Vercel and no build command is
required — `vercel.json` sets the cache and security headers. See
[DEPLOYMENT.md](DEPLOYMENT.md) for the preview-first workflow.

## Licence

MIT.
