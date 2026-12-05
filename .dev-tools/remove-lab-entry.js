/* Remove the CSE260 / CSE350 laboratory entry from the portfolio.
 *
 * The entry spans from its comment marker to the closing </article> of that
 * card. It is located structurally rather than by a fixed line number, so
 * the edit stays correct if the surrounding markup shifts.
 */
const fs = require('fs');
const path = require('path');

const FILE = path.resolve(__dirname, '..', 'index.html');
let html = fs.readFileSync(FILE, 'utf8');

const startMarker = '      <!-- Lab work -->';
const endMarker = '      </article>\n';

const start = html.indexOf(startMarker);
if (start === -1) {
  console.error('lab block start not found');
  process.exit(1);
}

// Find the </article> that closes this card: the first one after the start.
const artEnd = html.indexOf(endMarker, start);
if (artEnd === -1) {
  console.error('lab block end not found');
  process.exit(1);
}

const block = html.slice(start, artEnd + endMarker.length);

// Sanity: the block we are about to remove must actually be the CSE260/CSE350
// card, and must not contain any other hardware project.
if (!/CSE260/.test(block) || !/CSE350/.test(block)) {
  console.error('target block does not contain CSE260/CSE350 — aborting');
  console.error(block.slice(0, 400));
  process.exit(1);
}

const otherProjects = ['PoultryGuardian', 'Smart Bin', 'Touchless'];
const leaked = otherProjects.filter(p => block.includes(p));
if (leaked.length) {
  console.error('target block also contains other projects: ' + leaked.join(', ') + ' — aborting');
  process.exit(1);
}

const before = html.length;
html = html.slice(0, start) + html.slice(artEnd + endMarker.length);

fs.writeFileSync(FILE, html);
console.log('removed ' + block.length + ' bytes (CSE260/CSE350 card)');
console.log('file: ' + before + ' -> ' + html.length + ' bytes');
