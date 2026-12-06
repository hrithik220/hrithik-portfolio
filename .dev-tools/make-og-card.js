/* Generates the social sharing card (Open Graph / Twitter card).
   Renders an HTML mock in the browser and exports a 1200x630 PNG.
   Run: node .dev-tools/make-og-card.js

   The card mirrors the site's own tokens: the warm paper canvas, the ink
   scale, and the single muted indigo accent. It uses the self-hosted fonts
   and the current portrait, so the card matches what a visitor sees.

   The previous version of this file painted the rejected green/gold/orange
   palette, fetched Google Fonts over the network, said "Hrithik Silawat"
   and carried no portrait. All four are fixed here. */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'assets', 'images', 'og-card.png');
const FONT_DIR = path.join(ROOT, 'assets', 'fonts');
const PORTRAIT = path.join(ROOT, 'assets', 'images', 'profile-800.webp');

/* Self-hosted fonts, inlined as data URLs so the card renders offline and
   never waits on a remote origin. */
const fontDataUrl = (file) =>
  'data:font/woff2;base64,' + fs.readFileSync(path.join(FONT_DIR, file)).toString('base64');

const inter = fontDataUrl('inter-var-latin.woff2');
const newsreader = fontDataUrl('newsreader-var-latin.woff2');
const mono = fontDataUrl('jetbrains-mono-var-latin.woff2');
const portrait = 'data:image/webp;base64,' + fs.readFileSync(PORTRAIT).toString('base64');

/* Tokens copied from assets/css/styles.css so the card cannot drift away
   from the page without someone editing both. */
const CANVAS = '#fbfaf8';
const INK = '#14161a';
const INK_3 = '#616876';
const ACCENT = '#3d5a9e';

const HTML = `<!doctype html>
<html><head><meta charset="utf-8">
<style>
  @font-face { font-family:'Inter'; font-style:normal; font-weight:400 600;
    src:url('${inter}') format('woff2-variations'); }
  @font-face { font-family:'Newsreader'; font-style:normal; font-weight:400 500;
    src:url('${newsreader}') format('woff2-variations'); }
  @font-face { font-family:'JetBrains Mono'; font-style:normal; font-weight:400 600;
    src:url('${mono}') format('woff2-variations'); }

  * { margin:0; padding:0; box-sizing:border-box; }
  body { width:1200px; height:630px; overflow:hidden; position:relative;
         font-family:'Inter',-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;
         background:${CANVAS}; color:${INK}; }

  /* One faint single-hue wash, under 6% opacity, fading to transparent at
     both edges. No second hue anywhere on the card. */
  .wash { position:absolute; width:760px; height:760px; right:-250px; top:-280px;
          border-radius:50%;
          background:radial-gradient(circle closest-side,
            rgba(61,90,158,.055) 0%,
            rgba(61,90,158,.022) 55%,
            rgba(61,90,158,0) 100%); }

  .wrap { position:relative; height:100%; display:flex; flex-direction:column;
          justify-content:space-between; padding:58px 68px; }

  .top { display:flex; align-items:center; gap:13px; }
  .mark { width:48px; height:48px; border-radius:13px; background:${INK}; color:${CANVAS};
          display:flex; align-items:center; justify-content:center;
          font-family:'Newsreader',Georgia,serif; font-size:28px; line-height:1; }
  .brand { font-size:19px; font-weight:600; letter-spacing:-.012em; }
  .rule { height:1px; width:78px; background:rgba(20,22,26,.14); }

  .mid { display:flex; align-items:flex-end; justify-content:space-between; gap:48px; }
  .copy { max-width:760px; }
  h1 { font-family:'Newsreader',Georgia,serif; font-weight:500;
       font-size:74px; line-height:1.03; letter-spacing:-.035em; }
  h1 em { font-style:italic; color:${ACCENT}; }
  .roles { margin-top:26px; display:flex; gap:9px; flex-wrap:wrap; }
  .chip { font-size:17px; font-weight:500; letter-spacing:-.005em;
          padding:9px 16px; border-radius:999px; border:1px solid rgba(20,22,26,.13);
          background:#fff; color:${INK_3}; }

  .portrait { flex:0 0 auto; width:196px; height:245px; border-radius:16px;
              overflow:hidden; border:1px solid rgba(20,22,26,.13);
              background:#efece7; }
  .portrait img { width:100%; height:100%; object-fit:cover; object-position:50% 30%;
                  display:block; }

  .foot { display:flex; align-items:flex-end; justify-content:space-between; gap:32px; }
  .who { font-size:24px; font-weight:600; letter-spacing:-.015em; }
  .who small { display:block; font-size:17px; font-weight:400; color:${INK_3}; margin-top:5px; }
  .who .url { font-family:'JetBrains Mono',ui-monospace,Menlo,Consolas,monospace;
              font-size:16px; font-weight:500; color:${ACCENT}; letter-spacing:-.01em;
              margin-top:9px; }
  .stats { display:flex; gap:30px; }
  .stat b { display:block; font-size:27px; font-weight:600; letter-spacing:-.02em; }
  .stat span { font-size:13px; color:${INK_3}; letter-spacing:.05em; text-transform:uppercase; }
</style></head>
<body>
  <div class="wash"></div>
  <div class="wrap">
    <div class="top">
      <div class="mark">H</div>
      <div class="brand">Hrithik</div>
      <div class="rule"></div>
    </div>
    <div class="mid">
      <div class="copy">
        <h1>Software that holds up <em>under load.</em></h1>
        <div class="roles">
          <span class="chip">Full-stack platforms</span>
          <span class="chip">Applied deep learning</span>
          <span class="chip">Embedded systems</span>
        </div>
      </div>
      <div class="portrait"><img src="${portrait}" alt=""></div>
    </div>
    <div class="foot">
      <div class="who">Software Engineer
        <small>BRAC University · Dhaka, Bangladesh</small>
        <small class="url">hrithiksilawat.vercel.app</small>
      </div>
      <div class="stats">
        <div class="stat"><b>2,879</b><span>MRI series</span></div>
        <div class="stat"><b>0.933</b><span>Best ROC-AUC</span></div>
        <div class="stat"><b>10+</b><span>Live projects</span></div>
      </div>
    </div>
  </div>
</body></html>`;

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
  await page.setContent(HTML, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  await new Promise(r => setTimeout(r, 400));

  const shot = await page.screenshot({ type: 'png' });
  await browser.close();

  /* Puppeteer returns a Buffer in recent versions; older ones return a data URL. */
  const bytes = Buffer.isBuffer(shot)
    ? shot
    : Buffer.from(String(shot).split(',')[1], 'base64');
  fs.writeFileSync(OUT, bytes);
  console.log('wrote ' + OUT + '  1200x630  ' + bytes.length + ' bytes');
})();
