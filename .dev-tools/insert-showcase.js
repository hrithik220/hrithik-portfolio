/* Insert the product-showcase block, replacing the old featured article.
 * Reads the showcase markup from showcase-block.html and splices it in
 * between the <!-- Featured: Blood Lagbe --> marker and <div class="projects">.
 */
const fs = require('fs');
const path = require('path');

const FILE = path.resolve(__dirname, '..', 'index.html');
const BLOCK_FILE = path.resolve(__dirname, 'showcase-block.html');

const html = fs.readFileSync(FILE, 'utf8');
const block = fs.readFileSync(BLOCK_FILE, 'utf8');

const marker = '<!-- Featured: Blood Lagbe -->';
const start = html.indexOf(marker);
const end = html.indexOf('    <div class="projects">');

if (start === -1 || end === -1) {
  console.error('could not locate the splice points — file unchanged');
  process.exit(1);
}
if (end < start) {
  console.error('splice points out of order — file unchanged');
  process.exit(1);
}

const out = html.slice(0, start) + block + html.slice(end);
fs.writeFileSync(FILE, out);
console.log('showcase inserted: ' + (end - start) + ' bytes replaced with ' +
  block.length + ' bytes');
