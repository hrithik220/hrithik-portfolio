/* Generates the social sharing card (Open Graph / Twitter card).
   Renders an HTML mock in the browser and exports a 1200x630 PNG.
   Run: node .dev-tools/make-og-card.js
*/
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

const OUT = path.resolve(__dirname, '..', 'assets', 'images', 'og-card.png');

/* The palette matches the site's tokens: green primary, yellow secondary,
   orange accent, on the warm off-white canvas. */
const HTML = `<!doctype html>
<html><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Newsreader:opsz,wght@6..72,400;6..72,500&display=swap" rel="stylesheet">
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body { width:1200px; height:630px; overflow:hidden;
         font-family:'Inter',-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;
         background:#fbfaf8; color:#14161a; position:relative; }
  .glow { position:absolute; border-radius:50%; filter:blur(90px); }
  .g1 { width:620px; height:620px; right:-160px; top:-220px; background:rgba(46,125,50,.16); }
  .g2 { width:420px; height:420px; right:140px; bottom:-220px; background:rgba(224,160,30,.16); }
  .g3 { width:340px; height:340px; left:-140px; bottom:-160px; background:rgba(230,110,25,.13); }
  .wrap { position:relative; height:100%; display:flex; flex-direction:column;
          justify-content:space-between; padding:66px 72px; }
  .top { display:flex; align-items:center; gap:14px; }
  .mark { width:54px; height:54px; border-radius:14px; background:#14161a; color:#fbfaf8;
          display:flex; align-items:center; justify-content:center;
          font-family:'Newsreader',Georgia,serif; font-size:31px; line-height:1; }
  .brand { font-size:20px; font-weight:600; letter-spacing:-.01em; }
  .brand span { color:#2e7d32; }
  .rule { height:3px; width:96px; border-radius:2px;
          background:linear-gradient(90deg,#2e7d32,#e0a01e 58%,#e66e19); }
  h1 { font-family:'Newsreader',Georgia,serif; font-weight:500;
       font-size:76px; line-height:1.04; letter-spacing:-.035em; max-width:880px; }
  h1 em { font-style:italic; color:#2e7d32; }
  .roles { margin-top:26px; display:flex; gap:10px; flex-wrap:wrap; }
  .chip { font-size:19px; font-weight:500; letter-spacing:-.005em;
          padding:10px 18px; border-radius:999px; border:1px solid rgba(20,22,26,.13);
          background:#fff; color:#3d4249; }
  .foot { display:flex; align-items:flex-end; justify-content:space-between; gap:32px; }
  .who { font-size:26px; font-weight:600; letter-spacing:-.015em; }
  .who small { display:block; font-size:19px; font-weight:400; color:#5c626b; margin-top:6px; }
  .url { font-size:20px; font-weight:500; color:#2e7d32; letter-spacing:-.005em; }
  .stats { display:flex; gap:34px; }
  .stat b { display:block; font-size:30px; font-weight:600; letter-spacing:-.02em; }
  .stat span { font-size:15px; color:#5c626b; letter-spacing:.03em; text-transform:uppercase; }
</style></head>
<body>
  <div class="glow g1"></div><div class="glow g2"></div><div class="glow g3"></div>
  <div class="wrap">
    <div class="top">
      <div class="mark">H</div>
      <div class="brand">Hrithik <span>Silawat</span></div>
    </div>
    <div>
      <h1>Software that holds up <em>under load.</em></h1>
      <div class="roles">
        <span class="chip">Full-stack platforms</span>
        <span class="chip">Applied deep learning</span>
        <span class="chip">Embedded systems</span>
      </div>
    </div>
    <div class="foot">
      <div class="who">Software Engineer
        <small>BRAC University · Dhaka, Bangladesh</small>
      </div>
      <div class="stats">
        <div class="stat"><b>2,879</b><span>MRI series</span></div>
        <div class="stat"><b>0.933</b><span>Best ROC-AUC</span></div>
        <div class="stat"><b>13</b><span>Projects</span></div>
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
  await new Promise(r => setTimeout(r, 500));

  const shot = await page.screenshot({ type: 'png' });
  await browser.close();

  // Puppeteer returns a Buffer in recent versions; older ones return a data URL.
  const bytes = Buffer.isBuffer(shot)
    ? shot
    : Buffer.from(String(shot).split(',')[1], 'base64');
  fs.writeFileSync(OUT, bytes);
  console.log('wrote ' + OUT + '  1200x630  ' + bytes.length + ' bytes');
})();
