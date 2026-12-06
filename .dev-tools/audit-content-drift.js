/* Content drift report: index.legacy.html.bak -> index.html
 *
 * The owner keeps all the original information and adds nothing false.
 * This compares the visible text of both documents, normalises it, and
 * reports which original strings are missing from the current build and
 * which current strings are new.
 *
 * Usage: node .dev-tools/audit-content-drift.js [legacyPath] [currentPath]
 */
const fs = require('fs');
const path = require('path');

const LEGACY = process.argv[2] || 'index.legacy.html.bak';
const CURRENT = process.argv[3] || 'index.html';

function visibleText(html) {
  return html
    // drop script and style content entirely
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    // comments
    .replace(/<!--[\s\S]*?-->/g, ' ')
    // tags
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/\s+/g, ' ')
    .trim();
}

function sentences(text) {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 2);
}

function words(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

const legacyText = visibleText(fs.readFileSync(LEGACY, 'utf8'));
const currentText = visibleText(fs.readFileSync(CURRENT, 'utf8'));

const legacyWords = new Set(words(legacyText));
const currentWords = new Set(words(currentText));

console.log('=== CONTENT DRIFT REPORT ===');
console.log(`  legacy visible chars : ${legacyText.length}`);
console.log(`  current visible chars: ${currentText.length}`);
console.log('');

/* ---- 1. legacy word vocabulary missing from current ---- */
const missingWords = [...legacyWords].filter((w) => !currentWords.has(w)).sort();
console.log(`--- 1. LEGACY WORDS ABSENT FROM CURRENT (${missingWords.length}) ---`);
console.log('  ' + (missingWords.join(', ') || '(none)'));
console.log('');

/* ---- 2. legacy sentences not present in current ---- */
const currentNorm = currentText.toLowerCase().replace(/\s+/g, ' ');
const legacySentences = sentences(legacyText);
const missingSentences = legacySentences.filter(
  (s) => !currentNorm.includes(s.toLowerCase().replace(/\s+/g, ' '))
);
console.log(`--- 2. LEGACY SENTENCES NOT IN CURRENT (${missingSentences.length}) ---`);
for (const s of missingSentences) console.log('  - ' + s.slice(0, 200));
console.log('');

/* ---- 3. current sentences not in legacy (new copy) ---- */
const legacyNorm = legacyText.toLowerCase().replace(/\s+/g, ' ');
const currentSentences = sentences(currentText);
const newSentences = currentSentences.filter(
  (s) => !legacyNorm.includes(s.toLowerCase().replace(/\s+/g, ' '))
);
console.log(`--- 3. CURRENT SENTENCES NOT IN LEGACY (${newSentences.length}) ---`);
for (const s of newSentences) console.log('  + ' + s.slice(0, 200));
console.log('');

/* ---- 4. false-claim scan ---- */
const CLAIM_PATTERNS = [
  /\b3rd\s*place\b/i,
  /\bfirst\s+place\b/i,
  /\bsecond\s+place\b/i,
  /\bthird\s+place\b/i,
  /\bwinner\b/i,
  /\bwon\b/i,
  /\bshortlisted\b/i,
  /\btop\s+50\b/i,
  /\bfinalist\b/i,
  /\branked\b/i,
  /\bplaced\b/i,
  /\b24\s+public\s+repositories\b/i,
  /\b65\s+automated\s+tests\b/i,
  /\b13\s+shipped\s+projects\b/i
];
console.log('--- 4. CLAIM SCAN IN CURRENT ---');
const html = fs.readFileSync(CURRENT, 'utf8');
let claimHits = 0;
for (const re of CLAIM_PATTERNS) {
  const m = html.match(re);
  if (m) {
    claimHits++;
    console.log(`  FOUND ${re} -> "${m[0]}"`);
  }
}
if (!claimHits) console.log('  no flagged claims found');
console.log('');

/* ---- 5. required legacy anchors present in current? ---- */
const REQUIRED = [
  ['hero headline', 'Software Engineer.'],
  ['hero tagline', 'Full-Stack Developer'],
  ['bio', 'Computer Science & Engineering'],
  /* The hero pill "Open to opportunities · BRAC University" was removed
     on purpose, so it is no longer a required string. The contact
     section's "Open for collaboration" is a different line, and it is
     still required. */
  ['contact collaboration line', 'Open for collaboration'],
  ['hero stat live projects', '10+'],
  ['hero stat years', '5+'],
  ['hero stat stack', 'PHP'],
  ['skill bar html', 'HTML & CSS'],
  ['subject mathematics', 'Mathematics & Theory'],
  ['subject core cs', 'Core Computer Science'],
  ['subject hardware', 'Systems & Hardware'],
  ['subject calculus', 'Calculus I & II'],
  ['subject automata', 'Automata & Computability'],
  ['subject vlsi', 'VLSI Design'],
  ['subject robotics', 'Robotics'],
  ['nav certificates', '#certificates'],
  ['blood lagbe', 'Blood Lagbe'],
  ['ominelle', 'Ominelle'],
  ['text to handwritten', 'Text to Handwritten'],
  ['studymate', 'StudyMate+'],
  ['avengers', 'Avengers Health Monitor'],
  ['render note', "Render"],
  ['certificate corner', 'Certificate Corner'],
  ['brac university', 'BRAC University'],
  ['dhaka imperial', 'Dhaka Imperial College'],
  ['national ideal', 'National Ideal School'],
  ['poultryguardian', 'PoultryGuardian'],
  ['build cost', '6,300'],
  ['smart bin', 'Touchless Smart Bin'],
  ['sorting accuracy', '96.7%'],
  ['test cycles', '30'],
  ['thesis title', 'Efficient Hybrid Deep Learning Model'],
  ['accuracy', '84.13%'],
  ['sensitivity', '90.68%'],
  ['roc auc', '0.933'],
  ['mri series', '2,879'],
  ['my contribution', 'My Contribution'],
  ['email', 'hrithiksilawat@gmail.com'],
  ['phone', '+880 1819 438089'],
  ['github', 'github.com/hrithik220'],
  ['linkedin', 'linkedin.com/in/hrithik-silawat'],
  ['facebook', 'facebook.com'],
  ['instagram', 'instagram.com/hrithiksilawat'],
  ['whatsapp', 'wa.me/8801819438089'],
  ['cv pdf', 'Hrithik-Dev-CV.pdf']
];
console.log('--- 5. REQUIRED CONTENT IN CURRENT ---');
/* The checks run against the visible text, not the raw source, so an
   ampersand written as `&amp;` in the markup still matches a needle
   written as `&`. The raw source is used as a fallback for the anchor
   checks, which are not visible text. */
const currentLower = currentText.toLowerCase();
const htmlLower = html.toLowerCase();
let absent = 0;
for (const [label, needle] of REQUIRED) {
  const lower = needle.toLowerCase();
  /* An anchor or a path only exists in the source. */
  const isMarkup = lower.startsWith('#') || lower.includes('/') || lower.includes('.pdf');
  const present = isMarkup
    ? htmlLower.includes(lower)
    : (currentLower.includes(lower) || htmlLower.includes(lower));
  if (!present) absent++;
  console.log(`  ${present ? 'OK  ' : 'MISS'} ${label.padEnd(28)} ${needle}`);
}

/* ---------- The Web3Forms key ----------
   The key is a client-side relay credential and it lives in
   assets/js/config.js, not in the HTML. This check reads it from the
   file that actually holds it and reports only a fingerprint — the key
   itself is never printed. */
console.log('');
console.log('--- 5b. WEB3FORMS KEY (in assets/js/config.js) ---');
const CONFIG_PATH = path.join(path.dirname(CURRENT), 'assets', 'js', 'config.js');
let keyPresent = false;
let keyDetail = 'config.js not found';
if (fs.existsSync(CONFIG_PATH)) {
  const configSrc = fs.readFileSync(CONFIG_PATH, 'utf8');
  const match = configSrc.match(/web3formsAccessKey\s*:\s*['"]([^'"]+)['"]/);
  if (match) {
    const key = match[1];
    keyPresent = key.length === 36 && /^0e7bee42/.test(key);
    /* Only the length and the first segment are reported. */
    keyDetail = `length=${key.length} prefix=${key.slice(0, 8)}…`;
  } else {
    keyDetail = 'web3formsAccessKey not found in config.js';
  }
} else {
  keyPresent = false;
}
if (!keyPresent) absent++;
console.log(`  ${keyPresent ? 'OK  ' : 'MISS'} web3forms key           ${keyDetail}`);
console.log('');
console.log(`=== ${absent} required item(s) absent, ${missingWords.length} legacy word(s) absent, ${newSentences.length} new sentence(s) ===`);
