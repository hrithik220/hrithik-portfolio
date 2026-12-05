/* Add the showcase stylesheet link and the showcase intro heading.
 * Small, surgical text substitutions.
 */
const fs = require('fs');
const path = require('path');

const FILE = path.resolve(__dirname, '..', 'index.html');
let html = fs.readFileSync(FILE, 'utf8');

/* 1. Link the stylesheet after the main one. */
const cssLink = '<link rel="stylesheet" href="assets/css/styles.css">';
if (!html.includes('assets/css/showcase.css')) {
  if (!html.includes(cssLink)) {
    console.error('stylesheet link not found — aborting');
    process.exit(1);
  }
  html = html.replace(cssLink, cssLink + '\n<link rel="stylesheet" href="assets/css/showcase.css">');
  console.log('linked showcase.css');
}

/* 2. Insert the intro heading before the showcase grid. */
const gridOpen = '<div class="showcase">';
const intro = `    <div class="showcase-intro rv">
      <p class="eyebrow eyebrow--accent">Shipped &amp; live</p>
      <h3 class="showcase-intro__title">Six products, running on the public internet.</h3>
      <p class="showcase-intro__body">
        Each of the projects below is deployed and reachable right now. The screens are
        captured from the live sites, not mock-ups.
      </p>
    </div>

`;
if (!html.includes('showcase-intro__title')) {
  const idx = html.indexOf(gridOpen);
  if (idx === -1) {
    console.error('showcase grid not found — aborting');
    process.exit(1);
  }
  html = html.slice(0, idx) + intro + html.slice(idx);
  console.log('inserted showcase intro');
}

fs.writeFileSync(FILE, html);
console.log('done, ' + html.length + ' bytes');
