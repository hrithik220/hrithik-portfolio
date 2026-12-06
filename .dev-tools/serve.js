/* Minimal static file server for local verification of the portfolio.
 * Not part of the deployed site — a dev utility only.
 *
 * Usage: node serve.js [port] [rootDir]
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const PORT = Number(process.argv[2]) || 8899;

/* The root defaults to the project directory one level up from this
   script, so `npm run dev` serves the site without the caller having to
   name a path. A second argument still overrides it. */
const ROOT = path.resolve(process.argv[3] || path.join(__dirname, '..'));

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8'
};

/* Vercel compresses text responses automatically in production, so the
   local server does the same. Without this the verification suites
   measure a site that is larger on the wire than the one that will
   actually be deployed, and the performance numbers reported in the
   README would be pessimistic by the width of the compression.

   Only the text types are compressed. Images, fonts and the PDF are
   already compressed formats, and spending CPU on them would cost
   nothing and slow every request down. */
const COMPRESSIBLE = new Set(['.html', '.css', '.js', '.json', '.svg', '.txt', '.md']);

function acceptsGzip(req) {
  const header = req.headers['accept-encoding'] || '';
  return /\bgzip\b/.test(header);
}

http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';

  // Resolve inside ROOT only — no path traversal.
  const filePath = path.resolve(ROOT, '.' + urlPath);
  if (!filePath.startsWith(path.resolve(ROOT))) {
    res.writeHead(403).end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found: ' + urlPath);
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const type = TYPES[ext] || 'application/octet-stream';

    if (COMPRESSIBLE.has(ext) && acceptsGzip(req)) {
      const gzipped = zlib.gzipSync(data, { level: 9 });
      res.writeHead(200, {
        'Content-Type': type,
        'Content-Encoding': 'gzip',
        'Content-Length': gzipped.length,
        'Vary': 'Accept-Encoding',
        'Cache-Control': 'no-store'
      });
      res.end(gzipped);
      return;
    }

    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': data.length,
      'Vary': 'Accept-Encoding',
      'Cache-Control': 'no-store'
    });
    res.end(data);
  });
}).listen(PORT, '127.0.0.1', () => {
  console.log('Portfolio dev server: http://127.0.0.1:' + PORT + '/');
});
