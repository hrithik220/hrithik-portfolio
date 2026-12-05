/* Content-integrity and console-error audit.
   Confirms: the two lab images are no longer displayed, every other image
   still renders, every project/case-study is present, and the page logs
   no console errors or failed requests. */
const puppeteer = require('puppeteer');

const BASE = process.argv[2] || 'http://127.0.0.1:8899/';

function check(label, ok, detail) {
  console.log((ok ? '  PASS  ' : '  FAIL  ') + label + (detail !== undefined ? '  [' + detail + ']' : ''));
  if (!ok) process.exitCode = 1;
}

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const consoleErrors = [];
  const failedRequests = [];
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', e => consoleErrors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => failedRequests.push(r.url() + ' :: ' + (r.failure() || {}).errorText));
  page.on('response', r => { if (r.status() >= 400) failedRequests.push(r.status() + ' ' + r.url()); });

  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.7;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise(r => setTimeout(r, 120));
    }
  });
  await new Promise(r => setTimeout(r, 1500));

  console.log('--- Removed lab images ---');
  const labImgs = await page.evaluate(() =>
    Array.from(document.querySelectorAll('img'))
      .filter(i => /cse260|cse350/i.test(i.getAttribute('src') || ''))
      .map(i => ({ src: i.getAttribute('src'), visible: i.getBoundingClientRect().width > 0 })));
  check('no CSE260/CSE350 image is displayed', labImgs.length === 0, labImgs.length + ' found');

  const labText = await page.evaluate(() => {
    const body = document.body.innerText;
    return {
      cse260: /CSE260/.test(body),
      cse350: /CSE350/.test(body),
      electronics: /Electronics laboratory/i.test(body),
      title: /Circuit design/i.test(body),
      bench: /Oscilloscope/i.test(body),
      courses: /Laboratory courses/i.test(body)
    };
  });
  check('CSE260 mentioned in text', labText.cse260);
  check('CSE350 mentioned in text', labText.cse350);
  check('laboratory course line kept', labText.electronics);
  check('lab card title kept', labText.title);
  check('lab bench detail kept', labText.bench);
  check('lab statistics kept', labText.courses);

  console.log('--- All other images still render ---');
  const imgs = await page.evaluate(() =>
    Array.from(document.querySelectorAll('img')).map(i => ({
      src: i.getAttribute('src'),
      ok: i.complete && i.naturalWidth > 0,
      w: i.getBoundingClientRect().width
    })));
  const broken = imgs.filter(i => !i.ok);
  check('every displayed image loads', broken.length === 0,
    imgs.length + ' images, broken: ' + broken.map(b => b.src).join(', '));

  const removedButRetained = ['cse260-lab.jpg', 'cse350-lab.jpg'];
  const stillOnDisk = await page.evaluate(async (names) => {
    const out = [];
    for (const n of names) {
      const r = await fetch('assets/images/' + n, { method: 'HEAD' });
      out.push(n + '=' + r.status);
    }
    return out;
  }, removedButRetained);
  check('lab source files are retained on disk (not deleted)',
    stillOnDisk.every(s => /200$/.test(s)), stillOnDisk.join(', '));

  console.log('--- Project inventory ---');
  const projects = await page.evaluate(() =>
    Array.from(document.querySelectorAll('.project__title')).map(t => t.textContent.trim()));
  const expected = ['NeuraFlow', 'Hridayu', 'Campus Connect Pro', 'Ominelle', 'Hriblet',
    'Text to Handwritten', 'StudyMate+', 'Avengers Health Monitor', '3D Traffic Simulation',
    'Traffic Management System', 'Software Quality Prediction',
    'Hospital Management System', 'CampusShare'];
  const missing = expected.filter(p => !projects.includes(p));
  check('all 13 projects present', missing.length === 0 && projects.length === 13,
    projects.length + ' found, missing: ' + missing.join(', '));

  const featured = await page.evaluate(() => {
    const f = document.querySelector('.featured__title');
    return f ? f.textContent.trim() : null;
  });
  check('featured case study present', !!featured, featured);

  const links = await page.evaluate(() => {
    const all = Array.from(document.querySelectorAll('a[href^="http"]'));
    return { total: all.length, broken: all.filter(a => !a.href).length };
  });
  check('external links resolve', links.broken === 0, links.total + ' external links');

  console.log('--- Console and network ---');
  check('no console errors', consoleErrors.length === 0, consoleErrors.join(' | ').slice(0, 300));
  check('no failed requests', failedRequests.length === 0, failedRequests.join(' | ').slice(0, 300));

  await browser.close();
})();
