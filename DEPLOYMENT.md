# Deploying the redesign

The redesign is complete and committed on the `feature/redesign-portfolio` branch.
**Your production site has not been touched** — `hrithiksilawat.vercel.app` is still
serving the original build.

A Vercel **preview deployment** could not be generated from this machine because no
Vercel credentials are available here (no token in the environment, no `vercel login`
session, and Vercel now requires login even for `--temporary` deployments). Everything
needed to produce one is committed and ready — the steps below take about a minute.

---

## Option A — Vercel dashboard (no CLI install needed)

1. Push this branch to GitHub:
   ```bash
   git remote add origin https://github.com/hrithik220/hrithik-portfolio.git
   git push -u origin feature/redesign-portfolio
   ```
2. In the Vercel dashboard, open your existing project → **Settings → Git** →
   confirm the repository is connected, and make sure the branch
   `feature/redesign-portfolio` is included in the deployment trigger rules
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
git merge feature/redesign-portfolio
git push origin main
```

---

## What ships

| Path | Purpose |
|---|---|
| `index.html` | All markup — every section |
| `assets/css/styles.css` | Design system: tokens, layout, components, responsive rules |
| `assets/js/main.js` | Theme, navigation, scrollspy, reveal, contact form |
| `assets/js/config.js` | Runtime config — the Web3Forms relay key |
| `assets/images/` | Optimised project, lab and profile imagery |
| `Hrithik-Dev-CV.pdf` | Résumé |
| `vercel.json` | Cache + security headers, `cleanUrls` |

No build command, no framework, no runtime dependencies. `.dev-tools/` holds the local
verification scripts and is not part of the deployed site.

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
node .dev-tools/verify-responsive.js https://<your-deployment-url>/
node .dev-tools/verify-behaviour.js  https://<your-deployment-url>/
```

The responsive suite checks all eight target widths (1920 → 360) for horizontal
overflow, broken images, overlapping text and undersized tap targets. The behaviour
suite covers the theme toggle, mobile drawer, scrollspy, contact-form submission path,
accessibility basics and reduced-motion handling.
