/* Close the contact panel wrapper that was opened around the contact grid.
 * The panel needs one more closing </div> before the section ends.
 */
const fs = require('fs');
const path = require('path');

const FILE = path.resolve(__dirname, '..', 'index.html');
let html = fs.readFileSync(FILE, 'utf8');

/* The contact panel opens a <div class="contact__panel rv">, then a first
   column, then <div class="contact-grid__inner"> wrapping the old grid.
   The old grid's closing </div> ends contact-grid__inner; one more is
   needed to close the panel. */
const old = `        <p class="form__msg" id="formMsg" role="status" aria-live="polite"></p>
      </form>
    </div>
  </div>
</section>`;

const neu = `        <p class="form__msg" id="formMsg" role="status" aria-live="polite"></p>
      </form>
    </div>
      </div>
    </div>
  </div>
</section>`;

if (!html.includes(old)) {
  console.error('contact closing not found — file unchanged');
  process.exit(1);
}
html = html.replace(old, neu);
fs.writeFileSync(FILE, html);
console.log('contact panel closed, ' + html.length + ' bytes');
