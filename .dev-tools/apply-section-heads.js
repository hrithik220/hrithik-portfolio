/* Apply the shared editorial section-head treatment to every remaining
 * section, and give the contact section its closing-panel composition.
 * All copy is preserved verbatim.
 */
const fs = require('fs');
const path = require('path');

const FILE = path.resolve(__dirname, '..', 'index.html');
let html = fs.readFileSync(FILE, 'utf8');

/* ---------------------------------------------------- Section heads ------ */
const HEADS = [
  {
    eyebrow: '03 — Research',
    title: 'B.Sc. thesis: a sequence-aware model for cardiac MRI',
    note: 'A supervised research project in medical imaging, built at the Department of CSE,\n        BRAC University with a five-member team.'
  },
  {
    eyebrow: '04 — Embedded systems',
    title: 'Hardware that has to work in the real world',
    note: 'Coursework projects at BRAC University where the firmware, the circuit and the\n        operating cost all had to be right. Figures are measured, not estimated.'
  },
  {
    eyebrow: '08 — Contact',
    title: 'Get in touch',
    note: 'Open to internships, graduate roles, research collaborations or a conversation about\n        building something properly. I usually reply within 24 hours.'
  }
];

for (const h of HEADS) {
  const old = `    <div class="section-head">
      <span class="eyebrow eyebrow--accent">${h.eyebrow}</span>
      <h2>${h.title}</h2>
      <p class="lead">
        ${h.note}
      </p>
    </div>`;

  const neu = `    <div class="section-head">
      <div>
        <span class="eyebrow eyebrow--accent">${h.eyebrow}</span>
        <h2 class="section-head__title">${h.title}</h2>
      </div>
      <p class="section-head__note">
        ${h.note}
      </p>
    </div>`;

  if (!html.includes(old)) { console.error('head not matched: ' + h.eyebrow); continue; }
  html = html.replace(old, neu);
  console.log('ok: head ' + h.eyebrow);
}

/* The two heads with no note paragraph. */
const PLAIN = [
  { eyebrow: '06 — Education', title: 'Academic background' },
  { eyebrow: '07 — Certificates', title: 'Continuous learning' }
];
for (const h of PLAIN) {
  const old = `    <div class="section-head">
      <span class="eyebrow eyebrow--accent">${h.eyebrow}</span>
      <h2>${h.title}</h2>
    </div>`;
  const neu = `    <div class="section-head">
      <div>
        <span class="eyebrow eyebrow--accent">${h.eyebrow}</span>
        <h2 class="section-head__title">${h.title}</h2>
      </div>
    </div>`;
  if (!html.includes(old)) { console.error('plain head not matched: ' + h.eyebrow); continue; }
  html = html.replace(old, neu);
  console.log('ok: head ' + h.eyebrow);
}

/* ---------------------------------------------------- Contact panel ------ */
const contactOld = `    <div class="contact-grid">
      <div>`;

const contactNew = `    <div class="contact__panel rv">
      <div>
        <p class="contact__title">Let's build something that keeps running.</p>
        <p class="contact__lede">
          Whether it is a production platform, a research model or firmware that has to
          survive a real environment — I am interested in the parts that are hard.
        </p>
        <div class="contact__actions">
          <a class="btn btn--primary btn--lg" href="mailto:hrithiksilawat@gmail.com">
            <svg><use href="#i-mail"/></svg> hrithiksilawat@gmail.com
          </a>
          <a class="btn btn--ghost btn--lg" href="Hrithik-Dev-CV.pdf" download="Hrithik-Dev-CV.pdf" target="_blank" rel="noopener">
            <svg><use href="#i-download"/></svg> Résumé
          </a>
        </div>
      </div>

      <div class="contact-grid__inner">
      <div>`;

if (!html.includes(contactOld)) {
  console.error('contact grid not found');
} else {
  html = html.replace(contactOld, contactNew);
  console.log('ok: contact panel opened');
}

fs.writeFileSync(FILE, html);
console.log('done, ' + html.length + ' bytes');
