/* Apply the cinematic hero and about treatments.
 * Every word of the existing copy is preserved; only the arrangement and
 * the added proof band change.
 */
const fs = require('fs');
const path = require('path');

const FILE = path.resolve(__dirname, '..', 'index.html');
let html = fs.readFileSync(FILE, 'utf8');

function must(label, cond) {
  if (!cond) { console.error('FAILED: ' + label + ' — file unchanged'); process.exit(1); }
  console.log('ok: ' + label);
}

/* ---------------------------------------------------------------- 1. Hero */
const heroAnchor = `    </div>
  </div>
</section>

<!-- ============ About ============ -->`;

const proofBand = `    </div>

    <div class="proof" data-reveal>
      <div class="proof__item">
        <b class="proof__value count" data-count="13">13</b>
        <span class="proof__label">Shipped projects, six of them live</span>
      </div>
      <div class="proof__item">
        <b class="proof__value count" data-count="2879">2,879</b>
        <span class="proof__label">Cardiac MRI series in the thesis model</span>
      </div>
      <div class="proof__item">
        <b class="proof__value count" data-count="84.13" data-suffix="%">84.13%</b>
        <span class="proof__label">Best test accuracy on cardiac classification</span>
      </div>
      <div class="proof__item">
        <b class="proof__value">3<sup>rd</sup></b>
        <span class="proof__label">Place at the Aethermind 2026 competition</span>
      </div>
    </div>
  </div>
</section>

<!-- ============ About ============ -->`;

must('hero proof band', html.includes(heroAnchor));
html = html.replace(heroAnchor, proofBand);

/* --------------------------------------------------------------- 2. About */
const aboutOld = `    <div class="section-head">
      <span class="eyebrow eyebrow--accent">01 — About</span>
      <h2>An engineer who prefers working systems to working demos.</h2>
      <p class="lead">
        I'm a Computer Science and Engineering undergraduate at BRAC University. Most of my
        work starts as a course requirement and ends as something I keep running — a Laravel
        marketplace, a research model with an explainability layer, a bin that sorts its own waste.
      </p>
    </div>

    <div class="two-col">
      <div class="prose">`;

const aboutNew = `    <div class="section-head">
      <div>
        <span class="eyebrow eyebrow--accent">01 — About</span>
        <h2 class="section-head__title">An engineer who prefers working systems to working demos.</h2>
      </div>
      <p class="section-head__note">
        I'm a Computer Science and Engineering undergraduate at BRAC University. Most of my
        work starts as a course requirement and ends as something I keep running — a Laravel
        marketplace, a research model with an explainability layer, a bin that sorts its own waste.
      </p>
    </div>

    <div class="about__grid">
      <div class="about__prose">
        <p class="about__statement">
          My strongest work sits at the seam between
          <em>software architecture and the domain it serves</em>.
        </p>
        <div class="prose">`;

must('about head + grid open', html.includes(aboutOld));
html = html.replace(aboutOld, aboutNew);

/* Close the extra prose wrapper and the statement paragraph. */
const aboutClose = `        <p>
          I've also written firmware for an Arduino sorting bin and a poultry-monitoring system,
          because I want to understand the whole path from a sensor reading to a decision. That is
          the same path a web request takes, just with worse error messages.
        </p>
      </div>

      <aside>`;

const aboutCloseNew = `        <p>
          I've also written firmware for an Arduino sorting bin and a poultry-monitoring system,
          because I want to understand the whole path from a sensor reading to a decision. That is
          the same path a web request takes, just with worse error messages.
        </p>
        </div>
      </div>

      <aside>`;

must('about prose close', html.includes(aboutClose));
html = html.replace(aboutClose, aboutCloseNew);

/* The metrics aside is the second column of the about grid. */
const asideEnd = `        <p class="muted" style="font-size:.78rem;margin-top:.9rem;line-height:1.55">
          Figures are drawn from my own repositories and coursework — not estimates.
        </p>
      </aside>
    </div>
  </div>
</section>`;

const asideEndNew = `        <p class="muted" style="font-size:.78rem;margin-top:.9rem;line-height:1.55">
          Figures are drawn from my own repositories and coursework — not estimates.
        </p>
      </aside>
    </div>
  </div>
</section>`;

must('about aside end', html.includes(asideEnd));

/* Link the new stylesheet. */
if (!html.includes('assets/css/editorial.css')) {
  const link = '<link rel="stylesheet" href="assets/css/showcase.css">';
  must('showcase css link', html.includes(link));
  html = html.replace(link, link + '\n<link rel="stylesheet" href="assets/css/editorial.css">');
  console.log('ok: linked editorial.css');
}

fs.writeFileSync(FILE, html);
console.log('\ndone, ' + html.length + ' bytes');
