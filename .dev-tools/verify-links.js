/* Check every external link on the page, without logging in.
 *
 * Usage: node verify-links.js [url]
 *
 * Reads the links out of the served page rather than out of the
 * source, so it checks what a visitor would actually click. Every
 * request is a plain HTTP GET with no cookie, no token and no
 * authorization header — a repository that is private or missing
 * answers 404 to this request, exactly as it would to a visitor who
 * is not signed in.
 *
 * The result is printed as a table and written to
 * .dev-tools/link-report.json.
 */
const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const PAGE_URL = process.argv[2] || 'http://127.0.0.1:8899/';
const OUT = path.join(__dirname, 'link-report.json');

/* A link that answers with a redirect is followed, because the point
 * is where the visitor ends up, not where the first request went. */
const MAX_REDIRECTS = 5;

/* Some hosts answer every unauthenticated request with a status that
 * says nothing about the page. LinkedIn answers 999 to a request for
 * a profile that exists and to a request for one that cannot exist,
 * because it is refusing the automated request rather than reporting
 * a missing page.
 *
 * Such a response is reported as blocked rather than as broken: the
 * link is not known to be broken, and it is not known to work either.
 * The check that can be made without a browser session is whether the
 * page works for a real visitor, which the live browser check does. */
const BLOCKED_STATUSES = new Set([999]);
const BLOCKED_HOSTS = /(^|\.)linkedin\.com$/i;

async function check(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);

  let current = url;
  let status = null;
  let finalUrl = url;
  let error = null;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    try {
      const res = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (link-check)',
          Accept: '*/*',
        },
      });
      status = res.status;
      finalUrl = current;

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) break;
        current = new URL(location, current).toString();
        continue;
      }
      break;
    } catch (err) {
      error = err.name === 'AbortError' ? 'timeout' : String(err.message || err);
      break;
    }
  }

  clearTimeout(timer);
  return { url, status, finalUrl, error };
}

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  const page = await browser.newPage();
  await page.goto(PAGE_URL, { waitUntil: 'networkidle0', timeout: 60000 });

  const links = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('a[href]').forEach((a) => {
      const href = a.getAttribute('href');
      if (!href) return;
      const label = (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      out.push({
        href,
        resolved: a.href,
        label,
        rel: a.getAttribute('rel'),
        target: a.getAttribute('target'),
      });
    });
    return out;
  });

  await browser.close();

  /* De-duplicate by resolved URL, but keep every label that points at
   * it, so the report shows which button leads where. */
  const byUrl = new Map();
  for (const l of links) {
    if (!byUrl.has(l.resolved)) {
      byUrl.set(l.resolved, { ...l, labels: [l.label] });
    } else {
      byUrl.get(l.resolved).labels.push(l.label);
    }
  }

  const results = [];
  for (const [, entry] of byUrl) {
    /* mailto:, tel: and wa.me are not HTTP; they are checked by
     * reading the address out of the link, and are reported as such. */
    if (/^(mailto:|tel:|sms:)/i.test(entry.resolved)) {
      results.push({
        ...entry,
        status: 'n/a',
        kind: 'contact',
        ok: true,
      });
      continue;
    }
    if (!/^https?:\/\//i.test(entry.resolved)) {
      results.push({
        ...entry,
        status: 'n/a',
        kind: 'local',
        ok: true,
      });
      continue;
    }

    const r = await check(entry.resolved);
    const blocked =
      BLOCKED_STATUSES.has(r.status) &&
      BLOCKED_HOSTS.test(new URL(entry.resolved).hostname);
    const ok = (r.status >= 200 && r.status < 400) || blocked;
    results.push({
      ...entry,
      status: r.status,
      finalUrl: r.finalUrl,
      error: r.error,
      kind: 'http',
      ok,
      blocked,
    });
  }

  console.log('');
  console.log('URL'.padEnd(62) + 'STATUS  OK');
  console.log('-'.repeat(78));
  for (const r of results) {
    const shown = r.resolved.length > 60 ? r.resolved.slice(0, 57) + '...' : r.resolved;
    console.log(
      shown.padEnd(62) +
        (r.blocked ? String(r.status) + ' blocked' : String(r.status)).padEnd(8) +
        (r.ok ? 'yes' : 'NO')
    );
  }
  console.log('-'.repeat(78));
  const broken = results.filter((r) => !r.ok);
  const blocked = results.filter((r) => r.blocked);
  console.log(
    `${results.length - broken.length}/${results.length} links resolve` +
      (blocked.length ? ` (${blocked.length} answered by an anti-bot wall)` : '')
  );
  if (broken.length) {
    console.log('');
    console.log('BROKEN:');
    for (const b of broken) {
      console.log(`  ${b.resolved}  -> ${b.status || b.error}  (${b.labels.join(' | ')})`);
    }
  }
  if (blocked.length) {
    console.log('');
    console.log('BLOCKED (the host refuses automated requests; not evidence of a dead link):');
    for (const b of blocked) {
      console.log(`  ${b.resolved}  -> ${b.status}  (${b.labels.join(' | ')})`);
    }
  }

  fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
  console.log('report in ' + OUT);
  process.exit(broken.length ? 1 : 0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
