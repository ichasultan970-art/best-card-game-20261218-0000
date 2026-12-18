// Local static development server for Fourfold Crown (Node 22, standard library only).
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const GAME_ROOT = resolve(fileURLToPath(new URL('./game', import.meta.url)));

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
};

function parsePort(argv: string[]): number {
  const idx = argv.indexOf('--port');
  if (idx === -1) return 8080;
  const val = Number(argv[idx + 1]);
  return Number.isInteger(val) && val > 0 && val < 65536 ? val : 8080;
}

const port = parsePort(process.argv.slice(2));

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  let reqPath: string;
  try {
    reqPath = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400).end('Bad request');
    return;
  }

  if (reqPath === '/' || reqPath.endsWith('/')) reqPath += 'index.html';
  const resolved = resolve(join(GAME_ROOT, normalize(reqPath)));
  if (resolved !== GAME_ROOT && !resolved.startsWith(GAME_ROOT + sep)) {
    res.writeHead(403).end('Forbidden');
    return;
  }

  let size = 0;
  try {
    const info = statSync(resolved);
    if (!info.isFile()) {
      res.writeHead(404).end('Not found');
      return;
    }
    size = info.size;
  } catch {
    res.writeHead(404).end('Not found');
    return;
  }

  const contentType = MIME_TYPES[extname(resolved).toLowerCase()] ?? 'application/octet-stream';
  res.writeHead(200, {
    'content-type': contentType,
    'content-length': size,
    'cache-control': 'no-store',
  });
  createReadStream(resolved).pipe(res);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Fourfold Crown serving game/ on http://127.0.0.1:${port}`);
});
