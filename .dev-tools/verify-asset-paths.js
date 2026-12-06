/* Check that every local file the page references exists on disk.
 *
 * A path in the markup that does not resolve is a 404 on the live site,
 * and it is the kind of thing that is easy to miss because the rest of
 * the page still looks right. This reads the references straight out of
 * index.html, so it cannot drift from what the page actually asks for.
 *
 * Run: node .dev-tools/verify-asset-paths.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const HTML = path.join(ROOT, 'index.html');

const html = fs.readFileSync(HTML, 'utf8');

const refs = [];
const attrPattern = /(?:src|href)\s*=\s*"([^"]+)"/g;
let m;
while ((m = attrPattern.exec(html)) !== null) {
  const raw = m[1].trim();
  if (!raw) continue;
  if (raw.startsWith('#')) continue;
  if (/^(https?:|mailto:|tel:|data:|javascript:)/i.test(raw)) continue;
  refs.push({ raw, path: raw.split('#')[0].split('?')[0] });
}

/* The stylesheets also reference images and fonts. */
const cssDir = path.join(ROOT, 'assets', 'css');
for (const file of fs.readdirSync(cssDir).filter(f => f.endsWith('.css'))) {
  const css = fs.readFileSync(path.join(cssDir, file), 'utf8');
  const urlPattern = /url\(\s*['"]?([^'")]+)['"]?\s*\)/g;
  let u;
  while ((u = urlPattern.exec(css)) !== null) {
    const raw = u[1].trim();
    if (!raw || raw.startsWith('data:') || /^(https?:|\/\/)/i.test(raw)) continue;
    refs.push({
      raw,
      path: path.join('assets', 'css', raw),
      from: 'assets/css/' + file
    });
  }
}

let missing = 0;
const seen = new Set();
for (const r of refs) {
  const key = r.path;
  if (seen.has(key)) continue;
  seen.add(key);

  const abs = path.isAbsolute(r.path)
    ? r.path
    : path.join(ROOT, r.path);
  if (!fs.existsSync(abs)) {
    console.log('  MISSING  ' + r.path + (r.from ? '   (from ' + r.from + ')' : ''));
    missing++;
  }
}

console.log('\n' + (missing === 0
  ? 'All ' + seen.size + ' referenced files exist.'
  : missing + ' of ' + seen.size + ' referenced files are missing.'));
process.exit(missing === 0 ? 0 : 1);
