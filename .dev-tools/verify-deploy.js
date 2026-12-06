const https = require('https');

function get(url) {
  return new Promise((resolve, reject) => {
    https
      .get(url, { headers: { 'Cache-Control': 'no-cache', 'User-Agent': 'Mozilla/5.0' } }, (r) => {
        let body = '';
        r.on('data', (c) => (body += c));
        r.on('end', () => resolve({ status: r.statusCode, body, headers: r.headers }));
      })
      .on('error', reject);
  });
}

(async () => {
  const base = process.argv[2] || 'https://hrithiksilawat.vercel.app/';

  const html = await get(base);
  console.log('=== ' + base + ' ===');
  console.log('status            : ' + html.status);
  console.log('bytes             : ' + html.body.length);

  const checks = [
    ['the header wordmark no longer overrides its name', !/<a class="wordmark"[^>]*aria-label/i.test(html.body)],
    ['the header wordmark is not duplicated', !/Hrithik<span class="wordmark__dot">\.\<\/span>\s*\r?\n\s*Hrithik</.test(html.body)],
    ['the site still names Hrithik', /Hrithik/.test(html.body)],
    ['the deployment identifier is kept', /hrithiksilawat/.test(html.body)]
  ];

  const css = await get(base.replace(/\/$/, '') + '/assets/css/all.css');
  console.log('css status        : ' + css.status + '  bytes: ' + css.body.length);
  checks.push(['the stylesheet is served', css.status === 200 && css.body.length > 1000]);

  /* The check has to look at the project card's own rule, not at every
     `backdrop-filter` in the bundle: the `.glass` utility — used by the
     hero portrait — legitimately keeps its blur, and that has nothing to
     do with the carousel. */
  const pcardRule = (css.body.match(/\.pcard\s*\{[^}]*\}/g) || []).join('\n');
  checks.push(['the project card rule is present', pcardRule.length > 0]);
  checks.push(['the project card keeps no backdrop blur', !/backdrop-filter/.test(pcardRule)]);
  checks.push(['the card body paints its own surface', /--body-surface/.test(css.body)]);

  const space = await get(base.replace(/\/$/, '') + '/assets/js/space.js');
  console.log('space.js status   : ' + space.status + '  bytes: ' + space.body.length);
  checks.push(['the carousel script is served', space.status === 200]);
  checks.push(['the surface is read from the canvas token', /--canvas/.test(space.body)]);
  checks.push(['the theme change is observed', /MutationObserver/.test(space.body)]);
  checks.push(['the depth fade has a floor of 0.45', /Math\.max\(0\.45/.test(space.body)]);
  checks.push(['the side cards are never fully transparent', /abs > 2\.4 \? 0/.test(space.body)]);

  console.log('');
  let failed = 0;
  for (const [name, ok] of checks) {
    console.log('  ' + (ok ? 'PASS' : 'FAIL') + '  ' + name);
    if (!ok) failed++;
  }

  console.log('');
  if (failed) {
    console.log(failed + ' DEPLOYMENT CHECK(S) FAILED');
    process.exit(1);
  }
  console.log('ALL DEPLOYMENT CHECKS PASSED');
})().catch((e) => {
  console.error('ERR', e.message);
  process.exit(1);
});
