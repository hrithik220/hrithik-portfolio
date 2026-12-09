/* Rebuild the projects section with product-showcase entries for the
   projects that have a live deployment, while keeping every word of the
   original copy. Run once; it rewrites index.html between markers.
*/
const fs = require('fs');
const path = require('path');

/* RETIRED. This script still carries the old markup: a phone mockup
   beside each browser frame, and a second landscape screen layered
   behind it. Both were removed from the site, so running this script
   would put the phone frames and the layered compositions straight
   back into index.html.

   index.html is the source of truth for the showcase now. If the
   entries ever need rebuilding, edit index.html directly. */
console.error(
  'build-showcase.js is retired: it still carries the removed phone ' +
    'frames and layered compositions.\n' +
    'Edit index.html directly - running this would restore them.'
);
process.exit(1);

const FILE = path.resolve(__dirname, '..', 'index.html');
const START = '<!-- ==== SHOWCASE:START ==== -->';
const END = '<!-- ==== SHOWCASE:END ==== -->';

const html = fs.readFileSync(FILE, 'utf8');
const start = html.indexOf(START);
const end = html.indexOf(END);

if (start === -1 || end === -1) {
  console.error('markers not found — aborting, file unchanged');
  process.exit(1);
}

/* The block that follows the marker is the showcase markup.
   It is authored here so the transformation stays reviewable. */
const BLOCK = `    <!-- ==== SHOWCASE:START ==== -->
    <div class="showcase">

      <!-- Blood Lagbe — the platform showcase: full-width browser frame with
           a second screen layered behind it. -->
      <article class="showcase__item showcase__item--wide rv" id="showcase-blood-lagbe">
        <div class="showcase__visual rv--shot" data-parallax="0.03">
          <div class="compose compose--behind-right">
            <div class="compose__main browser shot-reveal">
              <span class="showcase__live"><i></i> Live</span>
              <div class="browser__bar">
                <span class="browser__dots"><i></i><i></i><i></i></span>
                <span class="browser__url">blood-lagbe-7twz.onrender.com</span>
              </div>
              <img class="browser__shot"
                   src="assets/images/projects/blood-lagbe-desktop.webp"
                   alt="Blood Lagbe homepage: a search field for finding a blood donor by blood group and district, with live counters for donors, requests served, lives helped and districts covered."
                   width="1600" height="1000" loading="lazy" decoding="async">
            </div>
            <div class="compose__back browser">
              <div class="browser__bar">
                <span class="browser__dots"><i></i><i></i><i></i></span>
                <span class="browser__url">blood-lagbe · how it works</span>
              </div>
              <img src="assets/images/projects/blood-lagbe-dashboard.webp"
                   alt="The Blood Lagbe donation flow, shown as four steps from a blood request through donor matching and hospital confirmation."
                   width="1600" height="1000" loading="lazy" decoding="async">
            </div>
          </div>
          <p class="shot-note">Captured from the live deployment</p>
        </div>

        <div class="showcase__copy" data-reveal>
          <span class="showcase__index">01 / Featured platform</span>
          <div class="showcase__kicker">
            <span class="badge badge--live">Live · Production platform</span>
          </div>
          <h3 class="showcase__title">Blood Lagbe</h3>
          <p class="showcase__kind">Laravel · PostgreSQL · Blade · Tailwind CSS</p>
          <p class="showcase__problem">
            A blood donation network for Bangladesh that connects people who need blood
            urgently with nearby donors. Built end-to-end on Laravel with a PostgreSQL
            datastore, Blade templates and a responsive Tailwind interface.
          </p>
          <p class="showcase__body">
            The engineering problem was modelling urgency: requests are typed by component
            and blood group, donors are filtered by availability and proximity, and the request
            state machine has to prevent a single donor from being dispatched twice in a race.
            Roles, validation and the donor-request join were designed together so that a
            request posted in the evening resolves correctly on a phone the next morning.
          </p>
          <div class="tags">
            <span class="tag">PHP</span>
            <span class="tag">Laravel</span>
            <span class="tag">Blade</span>
            <span class="tag">Tailwind CSS</span>
            <span class="tag">PostgreSQL</span>
            <span class="tag">REST</span>
          </div>
          <div class="showcase__actions">
            <a class="btn btn--primary" href="https://blood-lagbe-7twz.onrender.com/" target="_blank" rel="noopener">
              Visit platform <svg><use href="#i-external"/></svg>
            </a>
            <a class="btn btn--ghost" href="https://github.com/hrithik220/blood-lagbe" target="_blank" rel="noopener">
              <svg><use href="#i-github-stroke"/></svg> Source
            </a>
          </div>
          <p class="note">
            Hosted on Render's free tier — the instance sleeps between visits, so the first
            load can take 30–50 seconds while it wakes up.
          </p>
        </div>
      </article>

      <!-- Hridayu — desktop and mobile presented together. -->
      <article class="showcase__item showcase__item--reverse rv" id="showcase-hridayu">
        <div class="showcase__visual rv--shot">
          <div class="devices">
            <div class="browser shot-reveal">
              <span class="showcase__live"><i></i> Live</span>
              <div class="browser__bar">
                <span class="browser__dots"><i></i><i></i><i></i></span>
                <span class="browser__url">hridayu.vercel.app</span>
              </div>
              <img class="browser__shot"
                   src="assets/images/projects/hridayu-desktop.webp"
                   alt="Hridayu: a cardiac screening platform whose landing page shows an ECG trace and the headline 'Cardiac screening for every district'."
                   width="1600" height="1000" loading="lazy" decoding="async">
            </div>
            <div class="device">
              <div class="device__screen">
                <img src="assets/images/projects/hridayu-mobile.webp"
                     alt="The Hridayu mobile interface, showing the patient intake and screening flow on a phone."
                     width="720" height="1558" loading="lazy" decoding="async">
              </div>
            </div>
          </div>
          <p class="shot-note">Desktop and mobile, captured from the live deployment</p>
        </div>

        <div class="showcase__copy" data-reveal>
          <span class="showcase__index">02 / Applied research</span>
          <div class="showcase__kicker">
            <span class="badge badge--prototype">Aethermind 2026</span>
            <span class="badge badge--live">Live</span>
          </div>
          <h3 class="showcase__title">Hridayu</h3>
          <p class="showcase__kind">React · TensorFlow · Grad-CAM · PostgreSQL</p>
          <p class="showcase__problem">
            An AI-assisted cardiac screening and specialist-referral platform for Bangladesh,
            built on the findings of my thesis. A clinic uploads a cardiac MRI series, the hybrid
            model returns a Normal/Sick prediction with a confidence score and a Grad-CAM heatmap,
            and the case is triaged Red, Amber or Green for cardiologist review. Low-confidence
            cases always route to a human — the model assists, the doctor decides.
          </p>
          <div class="showcase__actions">
            <a class="btn btn--primary" href="https://hridayu.vercel.app/" target="_blank" rel="noopener">
              Open the app <svg><use href="#i-external"/></svg>
            </a>
            <a class="btn btn--ghost" href="https://github.com/hrithik220/hridayu" target="_blank" rel="noopener">
              <svg><use href="#i-github-stroke"/></svg> Source
            </a>
          </div>
        </div>
      </article>

      <!-- Ominelle — the storefront, presented large with its collection view
           layered behind. -->
      <article class="showcase__item showcase__item--wide rv" id="showcase-ominelle">
        <div class="showcase__visual rv--shot" data-parallax="0.025">
          <div class="compose compose--behind-right">
            <div class="compose__main browser shot-reveal">
              <span class="showcase__live"><i></i> Live</span>
              <div class="browser__bar">
                <span class="browser__dots"><i></i><i></i><i></i></span>
                <span class="browser__url">ominelle.vercel.app</span>
              </div>
              <img class="browser__shot"
                   src="assets/images/projects/ominelle-desktop.webp"
                   alt="Ominelle, a jewellery storefront: a full product hero with the collection grid below showing items priced in Bangladeshi taka and a cart badge in the navigation."
                   width="1600" height="1000" loading="lazy" decoding="async">
            </div>
            <div class="compose__back browser">
              <div class="browser__bar">
                <span class="browser__dots"><i></i><i></i><i></i></span>
                <span class="browser__url">ominelle · collection</span>
              </div>
              <img src="assets/images/projects/ominelle-collection.webp"
                   alt="The Ominelle collection page listing jewellery products in a multi-column layout with prices in taka."
                   width="1600" height="1000" loading="lazy" decoding="async">
            </div>
          </div>
          <p class="shot-note">Captured from the live deployment</p>
        </div>

        <div class="showcase__copy" data-reveal>
          <span class="showcase__index">03 / Commerce</span>
          <div class="showcase__kicker">
            <span class="badge badge--live">Live</span>
          </div>
          <h3 class="showcase__title">Ominelle</h3>
          <p class="showcase__kind">HTML · CSS · JavaScript · E-commerce</p>
          <p class="showcase__problem">
            A production e-commerce platform for a jewellery brand, with a responsive product
            catalogue, structured product pages and a customer-facing ordering flow. Built as a
            real storefront rather than a catalogue demo.
          </p>
          <div class="showcase__actions">
            <a class="btn btn--primary" href="https://ominelle.vercel.app/" target="_blank" rel="noopener">
              Visit the store <svg><use href="#i-external"/></svg>
            </a>
            <a class="btn btn--ghost" href="https://github.com/hrithik220/ominelle" target="_blank" rel="noopener">
              <svg><use href="#i-github-stroke"/></svg> Source
            </a>
          </div>
        </div>
      </article>

      <!-- StudyMate+ — a compact showcase with the phone mock-up. -->
      <article class="showcase__item showcase__item--reverse rv" id="showcase-studymate">
        <div class="showcase__visual rv--shot">
          <div class="devices">
            <div class="browser shot-reveal">
              <span class="showcase__live"><i></i> Live</span>
              <div class="browser__bar">
                <span class="browser__dots"><i></i><i></i><i></i></span>
                <span class="browser__url">hrithik220.github.io/studymate</span>
              </div>
              <img class="browser__shot"
                   src="assets/images/projects/studymate-desktop.webp"
                   alt="StudyMate+ interface with tabs for flashcards, quizzes and a focus timer, and a panel for generating flashcards from pasted notes."
                   width="1600" height="1000" loading="lazy" decoding="async">
            </div>
            <div class="device">
              <div class="device__screen">
                <img src="assets/images/projects/studymate-mobile.webp"
                     alt="The StudyMate+ mobile layout with the flashcard generator."
                     width="720" height="1558" loading="lazy" decoding="async">
              </div>
            </div>
          </div>
          <p class="shot-note">Captured from the live deployment</p>
        </div>

        <div class="showcase__copy" data-reveal>
          <span class="showcase__index">04 / Productivity</span>
          <div class="showcase__kicker">
            <span class="badge badge--live">Live</span>
          </div>
          <h3 class="showcase__title">StudyMate+</h3>
          <p class="showcase__kind">JavaScript · AI · HTML · CSS</p>
          <p class="showcase__problem">
            A study companion that turns notes into AI-generated flashcards, builds interactive
            quizzes from material and includes a focus timer, so revision sessions are structured
            around one tool instead of several.
          </p>
          <div class="showcase__actions">
            <a class="btn btn--primary" href="https://hrithik220.github.io/studymate/" target="_blank" rel="noopener">
              Open the app <svg><use href="#i-external"/></svg>
            </a>
            <a class="btn btn--ghost" href="https://github.com/hrithik220/studymate" target="_blank" rel="noopener">
              <svg><use href="#i-github-stroke"/></svg> Source
            </a>
          </div>
        </div>
      </article>

      <!-- Text to Handwritten — the tool interface, large. -->
      <article class="showcase__item showcase__item--wide rv" id="showcase-text-to-handwritten">
        <div class="showcase__visual rv--shot" data-parallax="0.02">
          <div class="compose compose--behind-right">
            <div class="compose__main browser shot-reveal">
              <span class="showcase__live"><i></i> Live</span>
              <div class="browser__bar">
                <span class="browser__dots"><i></i><i></i><i></i></span>
                <span class="browser__url">text-to-handwritten-hrithik.vercel.app</span>
              </div>
              <img class="browser__shot"
                   src="assets/images/projects/text-to-handwritten-desktop.webp"
                   alt="Text to Handwriting: a control panel for choosing a handwriting font, ink colour and paper style beside the rendered handwritten page."
                   width="1600" height="1000" loading="lazy" decoding="async">
            </div>
            <div class="compose__back browser">
              <div class="browser__bar">
                <span class="browser__dots"><i></i><i></i><i></i></span>
                <span class="browser__url">text-to-handwritten · mobile</span>
              </div>
              <img src="assets/images/projects/text-to-handwritten-mobile.webp"
                   alt="The mobile layout of the Text to Handwriting tool with the settings controls stacked above the output."
                   width="720" height="1558" loading="lazy" decoding="async">
            </div>
          </div>
          <p class="shot-note">Captured from the live deployment</p>
        </div>

        <div class="showcase__copy" data-reveal>
          <span class="showcase__index">05 / Tooling</span>
          <div class="showcase__kicker">
            <span class="badge badge--live">Live</span>
          </div>
          <h3 class="showcase__title">Text to Handwritten</h3>
          <p class="showcase__kind">JavaScript · Canvas · CSS · Web fonts</p>
          <p class="showcase__problem">
            Converts typed text into realistic handwritten page images. Supports custom handwriting
            fonts, multiple ink colours and paper styles, rendering the output to canvas so the
            result is a usable page image rather than styled text.
          </p>
          <div class="showcase__actions">
            <a class="btn btn--primary" href="https://text-to-handwritten-hrithik.vercel.app/" target="_blank" rel="noopener">
              Open the tool <svg><use href="#i-external"/></svg>
            </a>
            <a class="btn btn--ghost" href="https://github.com/hrithik220/text-to-handwritten" target="_blank" rel="noopener">
              <svg><use href="#i-github-stroke"/></svg> Source
            </a>
          </div>
        </div>
      </article>

      <!-- Avengers Health Monitor — the dashboard, with the phone mock-up. -->
      <article class="showcase__item showcase__item--reverse rv" id="showcase-avengers">
        <div class="showcase__visual rv--shot">
          <div class="devices">
            <div class="browser shot-reveal">
              <span class="showcase__live"><i></i> Live</span>
              <div class="browser__bar">
                <span class="browser__dots"><i></i><i></i><i></i></span>
                <span class="browser__url">hrithik220.github.io/avengers-health-monitor</span>
              </div>
              <img class="browser__shot"
                   src="assets/images/projects/avengers-dashboard.webp"
                   alt="The Avengers Health Monitor dashboard, showing hydration, calorie, sleep and activity trackers with an activity log and an add-water control."
                   width="1600" height="1000" loading="lazy" decoding="async">
            </div>
            <div class="device">
              <div class="device__screen">
                <img src="assets/images/projects/avengers-mobile.webp"
                     alt="The Avengers Health Monitor on a phone, showing the daily tracker rings."
                     width="720" height="1558" loading="lazy" decoding="async">
              </div>
            </div>
          </div>
          <p class="shot-note">Captured from the live deployment</p>
        </div>

        <div class="showcase__copy" data-reveal>
          <span class="showcase__index">06 / Health</span>
          <div class="showcase__kicker">
            <span class="badge badge--live">Live</span>
          </div>
          <h3 class="showcase__title">Avengers Health Monitor</h3>
          <p class="showcase__kind">HTML · CSS · JavaScript · Charting</p>
          <p class="showcase__problem">
            A health monitoring application with interactive tracking and real-time interface
            updates, built as a front-end exercise in live state management and responsive
            visualisation.
          </p>
          <div class="showcase__actions">
            <a class="btn btn--primary" href="https://hrithik220.github.io/avengers-health-monitor" target="_blank" rel="noopener">
              Open the app <svg><use href="#i-external"/></svg>
            </a>
            <a class="btn btn--ghost" href="https://github.com/hrithik220/avengers-health-monitor" target="_blank" rel="noopener">
              <svg><use href="#i-github-stroke"/></svg> Source
            </a>
          </div>
        </div>
      </article>

    </div>
    <!-- ==== SHOWCASE:END ==== -->`;

const out = html.slice(0, start) + BLOCK + html.slice(end + END.length);
fs.writeFileSync(FILE, out);
console.log('showcase block written: ' + (out.length - html.length >= 0 ? '+' : '') +
  (out.length - html.length) + ' bytes, total ' + out.length);
