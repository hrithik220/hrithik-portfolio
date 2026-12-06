/* One browser launcher for every script in this folder.
 *
 * The site is checked in Microsoft Edge, in headless mode only. Chrome
 * is not used: it hangs on this machine, and a headless run that opens a
 * visible window on someone's desktop is not acceptable either way.
 *
 * The launcher prefers the installed Edge. If Edge cannot be found or
 * fails to start, it falls back to the Chromium build that ships with
 * Puppeteer — never to Chrome, and never to a real browser profile.
 *
 * Every script in this folder should call `launchBrowser()` instead of
 * `puppeteer.launch()`, so that the browser choice is made in one place
 * and the `--no-sandbox` flags stay consistent.
 *
 * Usage:
 *     const { launchBrowser } = require('./browser');
 *     const browser = await launchBrowser();
 */
const fs = require('fs');
const puppeteer = require('puppeteer');

/* Candidate Edge locations, newest layout first. */
const EDGE_PATHS = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge Dev\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge Dev\\Application\\msedge.exe'
];

/* Where the browsers keep their per-user data. Each run gets its own
 * temporary profile, so a run never touches — or is blocked by — the
 * profile the person is actually signed in to. */
const EDGE_USER_DATA = process.env.EDGE_USER_DATA_DIR || null;

function findEdge() {
  /* An explicit path wins, for a machine where Edge lives somewhere else. */
  if (process.env.EDGE_PATH && fs.existsSync(process.env.EDGE_PATH)) {
    return process.env.EDGE_PATH;
  }
  for (const p of EDGE_PATHS) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

/* The flags every run uses.
 *
 * `--headless=new` is the new headless mode, which renders the page the
 * way a real browser does — with the same layout, the same fonts and the
 * same scrolling — so a measurement taken in it means something.
 *
 * `--no-sandbox` is required in the containers this is usually run in.
 * `--disable-gpu` keeps the software renderer in charge, which is what
 * makes a headless measurement reproducible. */
const BASE_ARGS = [
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-gpu',
  '--disable-dev-shm-usage',
  '--hide-scrollbars',
  '--mute-audio',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--disable-background-networking',
  '--disable-sync',
  '--disable-features=Translate,OptimizationHints,MediaRouter'
];

async function launchBrowser(options = {}) {
  const edge = findEdge();
  const launch = {
    headless: 'new',
    args: BASE_ARGS.slice(),
    protocolTimeout: options.protocolTimeout || 180000,
    ...options
  };

  if (edge) {
    launch.executablePath = edge;
    /* The Chrome/Edge profile directories are separate, but the flag is
     * harmless on Edge and keeps the two runtimes behaving alike. */
    launch.args = launch.args.concat([
      '--disable-features=ChromeSignin,EdgeSignin'
    ]);
  } else {
    /* Fall back to the Chromium that ships with Puppeteer. This is not
     * Chrome, and it is not the person's own browser. */
    launch.args = launch.args.concat([]);
  }

  try {
    const browser = await puppeteer.launch(launch);
    return browser;
  } catch (err) {
    if (!edge) throw err;
    /* Edge was found but would not start. Try the bundled Chromium
     * rather than failing the whole run. */
    const fallback = { ...launch };
    delete fallback.executablePath;
    return await puppeteer.launch(fallback);
  }
}

/* Close a browser and make sure no process it started is left behind.
 *
 * Puppeteer normally kills the browser when the connection closes, but a
 * page that is still holding a long-running task can survive that. This
 * is called from the `finally` of every script, so a run never leaves
 * an Edge window behind on the desktop. */
async function closeBrowser(browser) {
  if (!browser) return;
  try {
    await browser.close();
  } catch (err) {
    /* The browser may already be gone. Nothing to do. */
  }
  try {
    if (browser.process && !browser.process.killed) {
      browser.process.kill();
    }
  } catch (err) {
    /* Already gone. */
  }
}

module.exports = { launchBrowser, closeBrowser, findEdge, EDGE_PATHS };
