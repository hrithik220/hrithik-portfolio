/* Swap the old featured project + the six live-site project cards for the
 * product-showcase block. Every other project card is left untouched.
 *
 * Run once, then the file is committed as the new state.
 */
const fs = require('fs');
const path = require('path');

const FILE = path.resolve(__dirname, '..', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

/* 1. Remove the old featured project article (Blood Lagbe). */
const featuredStart = html.indexOf('    <!-- Featured: Blood Lagbe -->');
const featuredEnd = html.indexOf('    </article>\n', featuredStart);
if (featuredStart === -1 || featuredEnd === -1) {
  console.error('could not locate the featured article — aborting');
  process.exit(1);
}
const afterFeatured = featuredEnd + '    </article>\n'.length;

/* 2. Remove the six project cards that now live in the showcase:
      Hridayu, Ominelle, Text to Handwritten, StudyMate+, Avengers.
      Blood Lagbe was never a .project card. */
const LIVE_TITLES = [
  'Hridayu',
  'Ominelle',
  'Text to Handwritten',
  'StudyMate+',
  'Avengers Health Monitor'
];

let working = html.slice(afterFeatured);
let removed = 0;

for (const title of LIVE_TITLES) {
  const titleIdx = working.indexOf('<h3 class="project__title">' + title + '</h3>');
  if (titleIdx === -1) {
    console.error('project card not found: ' + title);
    continue;
  }
  // Walk back to the opening <article class="project rv"> for this card.
  const articleStart = working.lastIndexOf('      <article class="project rv">', titleIdx);
  if (articleStart === -1) { console.error('article open not found for ' + title); continue; }
  // Walk forward to its closing </article>.
  const articleEnd = working.indexOf('</article>', titleIdx);
  if (articleEnd === -1) { console.error('article close not found for ' + title); continue; }
  const endOfCard = articleEnd + '</article>'.length;
  // Swallow the trailing newline and any leading whitespace on the next line.
  let cut = endOfCard;
  if (working[cut] === '\r') cut++;
  if (working[cut] === '\n') cut++;
  working = working.slice(0, articleStart) + working.slice(cut);
  removed++;
}

const out = html.slice(0, afterFeatured) + working;
fs.writeFileSync(FILE, out);
console.log('removed ' + removed + ' project cards, ' + (out.length - html.length) + ' bytes delta');
