/* Restyle the skills section as a grouped typographic index.
 * Every technology and every group description is preserved verbatim.
 */
const fs = require('fs');
const path = require('path');

const FILE = path.resolve(__dirname, '..', 'index.html');
let html = fs.readFileSync(FILE, 'utf8');

/* 1. The section head becomes the shared editorial treatment. */
const headOld = `    <div class="section-head">
      <span class="eyebrow eyebrow--accent">05 — Skills</span>
      <h2>Tools I reach for</h2>
      <p class="lead">
        Grouped by what I actually use them for. I have deliberately not put proficiency
        percentages on these — a list of technologies is more useful than a made-up score.
      </p>
    </div>`;

const headNew = `    <div class="section-head">
      <div>
        <span class="eyebrow eyebrow--accent">05 — Skills</span>
        <h2 class="section-head__title">Tools I reach for</h2>
      </div>
      <p class="section-head__note">
        Grouped by what I actually use them for. I have deliberately not put proficiency
        percentages on these — a list of technologies is more useful than a made-up score.
      </p>
    </div>`;

if (!html.includes(headOld)) {
  console.error('skills head not found — file unchanged');
  process.exit(1);
}
html = html.replace(headOld, headNew);
console.log('ok: skills head');

/* 2. Each group becomes a labelled panel. The <h3> becomes the group label
      and the description sits under it, with the technologies as items. */
const GROUPS = [
  { h: 'Programming languages', p: 'Primary languages I build in, ordered by how much I use them.' },
  { h: 'Backend &amp; frameworks', p: 'Server-side work: routing, validation, persistence and background logic.' },
  { h: 'Frontend', p: 'Interfaces that stay usable on a phone and degrade gracefully.' },
  { h: 'Databases', p: 'Schema design, normalisation and query-level performance.' },
  { h: 'AI &amp; machine learning', p: 'Model design, training and — importantly — explainability.' },
  { h: 'Embedded &amp; hardware', p: 'Sensing, actuation and firmware that survives contact with reality.' },
  { h: 'Engineering practice', p: 'The habits that decide whether a project survives past week one.' },
  { h: 'CS fundamentals', p: 'Coursework foundations underpinning the applied work above.' }
];

let converted = 0;
for (const g of GROUPS) {
  // Match the existing group block, whatever tags it contains.
  const re = new RegExp(
    '      <div class="skill-group rv">\\s*' +
    '<h3>' + g.h.replace(/&/g, '&') + '</h3>\\s*' +
    '<p>[\\s\\S]*?</p>\\s*' +
    '<div class="tags">([\\s\\S]*?)</div>\\s*' +
    '</div>'
  );
  const m = html.match(re);
  if (!m) { console.error('group not matched: ' + g.h); continue; }

  // Split the tags into individual items.
  const tags = m[1].match(/<span class="tag">([\s\S]*?)<\/span>/g) || [];
  const items = tags.map(t => {
    const label = t.replace(/<[^>]+>/g, '').trim();
    return `          <span class="skill-item">${label}</span>`;
  }).join('\n');

  const replacement = `      <div class="skill-group rv">
        <h3 class="skill-group__label">${g.h}</h3>
        <p class="skill-group__note">${g.p}</p>
        <div class="skill-group__items">
${items}
        </div>
      </div>`;

  html = html.replace(re, replacement);
  converted++;
}
console.log('ok: ' + converted + ' skill groups converted');

/* 3. Wrap the groups in the new grid container. */
const wrapOld = '    <div class="skills">';
if (html.includes(wrapOld)) {
  html = html.replace(wrapOld, '    <div class="skills skill-groups">');
  console.log('ok: skills grid');
}

fs.writeFileSync(FILE, html);
console.log('done, ' + html.length + ' bytes');
