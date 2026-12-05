/* Remove exactly one surplus </div> in the contact section.
 * Structure (verified):
 *   div.contact__panel          (1387)
 *     div (intro column)        (1388) ... 1402 </div>
 *     div.contact-grid__inner   (1404)
 *       div (contact-list col)  (1405) ... 1450 </div>
 *       form#contactForm         (1452) ... 1484 </form>
 *     </div>   <-- closes contact-grid__inner
 *   </div>     <-- closes contact__panel
 *   </div>     <-- closes div.wrap
 * </section>
 *
 * We need to drop the surplus line between </form> and the two </div> that
 * close contact-grid__inner and contact__panel. We locate the </form> of
 * contactForm and inspect the following closing-div lines.
 */
const fs = require('fs');
const path = require('path');

const FILE = path.resolve(__dirname, '..', 'index.html');
const lines = fs.readFileSync(FILE, 'utf8').split(/\r?\n/);

const formIdx = lines.findIndex((l) => l.includes('</form>'));
if (formIdx === -1) {
  console.error('contactForm </form> not found');
  process.exit(1);
}

// Walk forward collecting the closing-div lines until </section>
const closers = [];
for (let i = formIdx + 1; i < lines.length; i++) {
  const t = lines[i].trim();
  if (t.startsWith('</section>')) break;
  if (/^<\/div>$/.test(t)) closers.push(i);
}

// We expect exactly 3 closers: contact-grid__inner, contact__panel, wrap.
// If there are 4, one is surplus.
if (closers.length === 4) {
  // Drop the second closer (index 1) — that is the extra contact__panel close.
  lines.splice(closers[1], 1);
  fs.writeFileSync(FILE, lines.join('\n'));
  console.log('removed 1 surplus </div> at line ' + (closers[1] + 1));
} else {
  console.log('closers after </form>: ' + closers.length + ' -> no change needed');
  console.log('lines: ' + closers.map((i) => (i + 1) + ':' + lines[i].trim()).join(' | '));
}
