/* Add a group heading above the source-only project grid. */
const fs = require('fs');
const path = require('path');

const FILE = path.resolve(__dirname, '..', 'index.html');
let html = fs.readFileSync(FILE, 'utf8');

if (html.includes('group-head__title')) {
  console.log('group head already present');
  process.exit(0);
}

const anchor = '    <div class="projects">';
const idx = html.indexOf(anchor);
if (idx === -1) {
  console.error('projects grid not found — aborting');
  process.exit(1);
}

const head = `    <div class="group-head rv">
      <div>
        <p class="eyebrow">Source-only projects</p>
        <h3 class="group-head__title">Also built, from the repository.</h3>
      </div>
      <p class="group-head__body">
        These eight are course and research projects with no public deployment. The source
        is public on GitHub, and the README for each one covers the approach.
      </p>
    </div>

`;

html = html.slice(0, idx) + head + html.slice(idx);
fs.writeFileSync(FILE, html);
console.log('group head inserted, ' + html.length + ' bytes');
