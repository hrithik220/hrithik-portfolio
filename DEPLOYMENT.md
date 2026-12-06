# Deploying the portfolio

The work is committed on the `feature/final-polish-refinement` branch, which builds on
`feature/product-showcase-refinement`, `feature/premium-upgrade` and
`feature/redesign-portfolio`.
**Your production site has not been touched** — `hrithiksilawat.vercel.app` is still
serving the original build (62,900 bytes, verified).

A Vercel **preview deployment** could not be generated from this machine because no
Vercel credentials are available here (no token in the environment, no `vercel login`
session, and Vercel requires login even for `--temporary` deployments). The repository
also has no git remote configured, so the branch could not be pushed from here either.
Everything needed to produce a preview is committed and ready — the steps below take
about a minute.

---

## Option A — Vercel dashboard (no CLI install needed)

1. Push this branch to GitHub:
   ```bash
   git remote add origin https://github.com/hrithik220/hrithik-portfolio.git
   git push -u origin feature/final-polish-refinement
   ```
2. In the Vercel dashboard, open your existing project → **Settings → Git** →
   confirm the repository is connected, and make sure the branch
   `feature/final-polish-refinement` is included in the deployment trigger rules
   (Production Branch stays on `main`).
3. Push the branch, or press **Redeploy**. Vercel automatically creates a
   **Preview Deployment** for any non-production branch.
4. Copy the preview URL from the Deployments tab.

**Production is untouched** — the preview deploys to a unique URL like
`hrithik-portfolio-<hash>.vercel.app`, and your live site keeps serving the old build
until you explicitly promote it.

---

## Option B — Vercel CLI

```bash
# One-time: authenticate
vercel login

# From the project root
vercel link                       # link to your existing project
vercel deploy --prebuilt          # or just: vercel
```

`vercel` uploads the static tree and returns a preview URL. It does **not** touch
production — `vercel --prod` does, and that step is deliberately left to you.

If you would rather not use the dashboard or CLI, any static host works: the site is
plain HTML/CSS/JS with no build step and no server-side runtime.

---

## Promoting to production later

Only when you are happy with the preview:

```bash
vercel --prod
```

or, in the dashboard, **Deployments → ⋯ → Promote to Production**.

To merge the work into `main` instead:

```bash
git checkout main
git merge feature/final-polish-refinement
git push origin main
```

---

## What ships

| Path | Purpose |
|---|---|
| `index.html` | All markup — every section |
| `assets/css/styles.css` | Design system: tokens, layout, components, motion, responsive rules |
| `assets/css/showcase.css` | Product-showcase system: browser frames, phone mockups, layered compositions |
| `assets/css/editorial.css` | Editorial layouts: hero proof band, about, skills index, contact panel |
| `assets/css/background.css` | The ambience layer: a faint monochrome dot grid and a single-hue vignette |
| `assets/css/space.css` | The cinematic space layer: the starfield canvas, the halo wash, the glass surfaces |
| `assets/css/space-components.css` | Space-layer components: the proof band, the phase markers, the floating chips |
| `assets/css/carousel.css` | The project carousel: the card frame, the accent gradients, the browser chrome |
| `assets/css/all.css` | The generated bundle the page loads — rebuilt with `npm run build:css` |
| `assets/js/main.js` | Theme, navigation, scrollspy, motion engine, contact form |
| `assets/js/space.js` | The starfield and halo renderer: one requestAnimationFrame loop, transform and opacity only |
| `assets/js/config.js` | Runtime config — the Web3Forms relay key |
| `assets/fonts/` | The four self-hosted WOFF2 files — Inter, JetBrains Mono, Newsreader, Newsreader italic |
| `assets/images/` | Optimised project, lab and profile imagery |
| `assets/images/projects/` | 16 genuine screenshots captured from the live project deployments |
| `Hrithik-Dev-CV.pdf` | Résumé |
| `vercel.json` | Cache + security headers, `cleanUrls` |

No build command, no framework, no runtime dependencies. `.dev-tools/` holds the local
verification scripts and is not part of the deployed site.


---

## The Content-Security-Policy

`vercel.json` sends a Content-Security-Policy. It is deliberately narrow:

| Directive | Allowed | Why |
|---|---|---|
| `default-src` | `'self'` | Nothing third-party by default |
| `script-src` | `'self'`, `'unsafe-inline'` | The inline theme/lite-mode snippet |
| `frame-src` | `'self'` | No frames are embedded |
| `img-src` | `'self'`, `data:` | The site's own images and inline SVG data URIs |
| `media-src` | `'self'` | No media is streamed |
| `connect-src` | `'self'`, `api.web3forms.com` | The contact form posts there |
| `form-action` | `'self'`, `api.web3forms.com` | The contact form |
| `object-src` | `'none'` | — |
| `base-uri` / `frame-ancestors` | `'self'` | — |

The policy is closed to everything except this origin and the Web3Forms endpoint the
contact form posts to. There is no third-party script, no font CDN and no embed.

The fonts are self-hosted, so `font-src` only needs `'self'` and `data:`. The
`'unsafe-inline'` in `script-src` is there for one inline snippet in `index.html` that
reads the saved theme before first paint; without it the page flashes the wrong theme
on load.

If you ever add a feature that needs a third-party origin, add that origin to the
relevant directive here as well as in `vercel.json` — the browser will block it
otherwise, and the failure will look like a silent bug rather than a CSP error.

---

## Rotating the contact-form key

The Web3Forms access key lives in `assets/js/config.js`. To change it, edit that one
line and redeploy — no application code is touched:

```js
window.PORTFOLIO_CONFIG = {
  web3formsAccessKey: 'your-new-key'
};
```

Get a new key from <https://web3forms.com> using the inbox you want messages delivered to.

---

## Verifying a deployment

```bash
npm install
npm run dev          # http://127.0.0.1:8899

# in another terminal, against the deployed URL
node .dev-tools/verify-responsive.js  https://<your-deployment-url>/
node .dev-tools/verify-behaviour.js   https://<your-deployment-url>/
node .dev-tools/verify-content.js     https://<your-deployment-url>/
node .dev-tools/verify-html.js        https://<your-deployment-url>/
node .dev-tools/verify-regressions.js https://<your-deployment-url>/
node .dev-tools/verify-fonts.js       https://<your-deployment-url>/
node .dev-tools/verify-images.js      https://<your-deployment-url>/
node .dev-tools/verify-palette.js     https://<your-deployment-url>/
node .dev-tools/verify-performance.js https://<your-deployment-url>/
```

Or, against the local server, `npm run verify` runs all nine suites in sequence.

The responsive suite checks all eight target widths (1920 → 360) for horizontal
overflow, broken images, overlapping text and undersized tap targets. The behaviour
suite covers the theme toggle, mobile drawer, scrollspy, motion engine, contact-form
submission path, accessibility basics and reduced-motion handling. The content suite
confirms every project and asset is present and that no console or network errors
occur. The HTML suite checks document structure, metadata, heading order, landmark
and label coverage. The regression suite holds the three permanent checks: the absence
of music and of any YouTube request, the contact panel's column widths, and font-swap
stability. The font suite confirms the self-hosted faces load, that the metric-matched
fallbacks cause no reflow, and that the page is readable without JavaScript. The image
suite checks that no photograph is cropped, that the proficiency rows and academic
subjects are separate elements with visible spacing, that the capitals share one cap
height, and that the lightbox opens and closes. The palette suite walks every visible
text node in both themes and asserts WCAG AA contrast, then confirms the palette is
still one neutral scale plus a single accent with no multi-hue gradient and no old
green, gold, orange or purple value anywhere in the stylesheets. The performance suite
measures LCP, CLS, scroll frame rate and total page weight against the Core Web Vitals
targets.
