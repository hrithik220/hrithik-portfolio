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
  css/styles.css        design system: tokens, layout, components, responsive rules
  js/main.js            theme, navigation, scrollspy, reveal, contact form
  js/config.js          runtime configuration (Web3Forms relay key)
  images/               optimised project, lab and profile imagery
Hrithik-Dev-CV.pdf      résumé
vercel.json             static hosting config, cache and security headers
.dev-tools/             local verification scripts (not part of the deployed site)
```

## Sections

About · Projects · Research (B.Sc. thesis) · Embedded systems · Skills · Education ·
Certificates · Contact.

## Design

Editorial rather than template. Warm off-white canvas, ink-black type, a single
restrained indigo accent, and hairline rules instead of heavy card chrome. Type pairs
Newsreader (display) with Inter (UI) and JetBrains Mono (technical labels). The dark
theme is a true inversion with its own token set — not a filter over the light one.

Responsive from 360px upward, with a proper drawer navigation and touch-sized controls
on small screens. All motion respects `prefers-reduced-motion`.

## Local development

```bash
npm install          # only needed for the verification scripts
npm run dev          # serves on http://127.0.0.1:8899
```

## Verification

```bash
npm run verify              # responsive + behaviour suites
npm run verify:responsive   # 8 viewports: overflow, images, overlap, tap targets
npm run verify:behaviour    # theme, drawer, scrollspy, form, accessibility
npm run capture             # screenshots of every section, both themes
```

The checks run headless Chrome against a locally served copy and assert observable
behaviour rather than implementation details.

## Deployment

The site is fully static. Connect the repository to Vercel and no build command is
required — `vercel.json` sets the cache and security headers.

## Licence

MIT.
