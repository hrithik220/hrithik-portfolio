/* Show the elements behind a Lighthouse audit, so a failure can be
 * acted on rather than guessed at.
 *
 * Run: node .dev-tools/lighthouse-detail.js <audit-id> [report.json]
 */
const fs = require('fs');
const path = require('path');

const AUDIT = process.argv[2] || 'color-contrast';
const REPORT = process.argv[3] || path.join(__dirname, 'lighthouse-mobile.json');

const lhr = JSON.parse(fs.readFileSync(REPORT, 'utf8'));
const audit = lhr.audits[AUDIT];

if (!audit) {
  console.log('No such audit: ' + AUDIT);
  console.log('Available: ' + Object.keys(lhr.audits).join(', '));
  process.exit(1);
}

console.log('=== ' + AUDIT + ' ===');
console.log('score: ' + audit.score);
console.log(audit.title || '');
if (audit.description) console.log(audit.description.replace(/\[[^\]]+\]\([^)]*\)/g, ''));

const items = (audit.details && audit.details.items) || [];
console.log('');
console.log('items: ' + items.length);

for (const item of items) {
  console.log('');
  console.log('  node: ' + (item.node ? (item.node.selector || item.node.snippet || '(no selector)') : '(no node)'));
  if (item.node && item.node.snippet) console.log('  html: ' + item.node.snippet);
  if (item.node && item.node.explanation) console.log('  why: ' + item.node.explanation);
  if (item.node && item.node.nodeLabel) console.log('  label: ' + item.node.nodeLabel);
  if (item.failureSummary) console.log('  summary: ' + item.failureSummary);
  if (item.explanation) console.log('  note: ' + item.explanation);
}
