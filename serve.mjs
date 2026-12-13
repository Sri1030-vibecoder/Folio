import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fs.realpathSync(path.dirname(fileURLToPath(import.meta.url)));
const ROOT_WITH_SEP = __dirname.endsWith(path.sep) ? __dirname : __dirname + path.sep;
const PORT = Number(process.env.PORT) || 4173;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.mp4': 'video/mp4',
  '.srt': 'text/plain; charset=utf-8'
};

const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin'
};

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, SECURITY_HEADERS);
    res.end('Method Not Allowed');
    return;
  }

  let rawPath = '/';
  try {
    rawPath = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch (_) {
    res.writeHead(400, SECURITY_HEADERS);
    res.end('Bad Request');
    return;
  }

  if (rawPath.includes('\0')) {
    res.writeHead(400, SECURITY_HEADERS);
    res.end('Bad Request');
    return;
  }

  const relPath = rawPath === '/' ? 'index.html' : rawPath.replace(/^\/+/, '');
  const segments = relPath.split(/[\\/]+/);
  if (segments.some((seg) => seg === '..' || seg.startsWith('.'))) {
    res.writeHead(403, SECURITY_HEADERS);
    res.end('Forbidden');
    return;
  }

  const candidatePath = path.resolve(__dirname, relPath);
  if (!candidatePath.startsWith(ROOT_WITH_SEP)) {
    res.writeHead(403, SECURITY_HEADERS);
    res.end('Forbidden');
    return;
  }

  fs.realpath(candidatePath, (realErr, realPath) => {
    if (realErr || !realPath.startsWith(ROOT_WITH_SEP)) {
      res.writeHead(404, SECURITY_HEADERS);
      res.end('Not found');
      return;
    }

    fs.readFile(realPath, (readErr, data) => {
      if (readErr) {
        res.writeHead(404, SECURITY_HEADERS);
        res.end('Not found');
        return;
      }
      const ext = path.extname(realPath).toLowerCase();
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream'
      });
      res.end(req.method === 'HEAD' ? undefined : data);
    });
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Folio workspace running at http://127.0.0.1:${PORT}`);
});
