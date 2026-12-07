/* Sync the static project copy in index.html from the canonical data
 * source in assets/js/projects.js.
 *
 * Usage:
 *   node sync-project-copy.js          write the changes
 *   node sync-project-copy.js --check  report the differences only
 *
 * The page renders the project copy twice: once from the static HTML,
 * which is what a reader without JavaScript sees, and once from
 * assets/js/projects.js, which overwrites it when the script runs.
 * Both have to carry the same words, or the page says one thing with
 * JavaScript and another without it.
 *
 * Rather than hand-editing the twelve blocks in index.html every time
 * the copy changes, this writes the static copy from the data source.
 * The data source stays the single place the words live.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const dataPath = path.join(root, 'assets', 'js', 'projects.js');
const htmlPath = path.join(root, 'index.html');

/* The data file is a browser script that assigns to window. It is run
 * in a sandbox that provides the small surface it needs, so the same
 * file that ships to the browser is the one that is read here. */
function readProjects() {
  const source = fs.readFileSync(dataPath, 'utf8');
  const sandbox = {
    window: {},
    document: {
      readyState: 'complete',
      addEventListener() {},
      querySelectorAll: () => [],
      querySelector: () => null,
    },
  };
  sandbox.window.addEventListener = () => {};
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);
  return sandbox.window.PROJECTS;
}

/* Collapse the whitespace of the data source's string concatenation
 * into the single spaces the HTML uses. */
function normalise(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

function main() {
  const check = process.argv.includes('--check');
  const projects = readProjects();
  const byKey = new Map(projects.map((p) => [p.key, p]));

  let html = fs.readFileSync(htmlPath, 'utf8');
  const changes = [];

  /* The card text and the showcase description. Both are found by
   * their data attributes, so the markup cannot drift away from the
   * data source. */
  const targets = [
    { part: 'cardtext', tag: 'p', cls: 'pcard__text', field: 'card' },
    { part: 'text', tag: 'p', cls: 'showcase__problem', field: 'entry' },
  ];

  for (const target of targets) {
    const pattern = new RegExp(
      '(<[^>]*class="' + target.cls + '"[^>]*data-part="' + target.part + '"[^>]*>)([\\s\\S]*?)(</)',
      'g'
    );

    html = html.replace(pattern, (match, open, body, close) => {
      const keyMatch = open.match(/data-project="([^"]+)"/);
      if (!keyMatch) return match;

      const project = byKey.get(keyMatch[1]);
      if (!project) return match;

      const wanted = normalise(project[target.field]);
      if (!wanted) return match;

      const current = normalise(body.replace(/<!--[\s\S]*?-->/g, ''));
      if (current === wanted) return match;

      changes.push({
        key: keyMatch[1],
        part: target.part,
        before: current,
        after: wanted,
      });

      /* Keep the copy marker comment if the block already had one. */
      const marker = body.match(/<!--[\s\S]*?-->/);
      const comment = marker ? marker[0] + '\n          ' : '';

      return open + '\n          ' + comment + wanted + '\n        ' + close;
    });
  }

  if (!changes.length) {
    console.log('the static copy in index.html already matches assets/js/projects.js');
    return;
  }

  console.log('=== ' + changes.length + ' block(s) differ ===');
  for (const c of changes) {
    console.log('');
    console.log('  ' + c.key + ' [' + c.part + ']');
    console.log('    before: ' + c.before.slice(0, 160));
    console.log('    after:  ' + c.after.slice(0, 160));
  }

  if (check) {
    console.log('');
    console.log('--check only: index.html was not written.');
    process.exit(1);
  }

  fs.writeFileSync(htmlPath, html);
  console.log('');
  console.log('index.html updated.');
}

main();
