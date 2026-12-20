import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
};

/** Serves a build as a host would: gzip, long cache for hashed files, index.html for every route. */
export async function serve(dist, port = 0) {
  const cache = new Map();
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    // An empty page of the same origin: a place to fill localStorage without loading the app.
    if (pathname === '/__blank') return void response.writeHead(200, { 'Content-Type': 'text/html' }).end();
    let file = join(dist, normalize(pathname));
    if (!file.startsWith(dist) || !existsSync(file) || !statSync(file).isFile()) file = join(dist, 'index.html');
    if (!cache.has(file)) cache.set(file, extname(file) === '.woff2' ? readFileSync(file) : gzipSync(readFileSync(file)));
    response.writeHead(200, {
      'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      ...(extname(file) !== '.woff2' && { 'Content-Encoding': 'gzip' }),
    });
    response.end(cache.get(file));
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  return { url: `http://localhost:${server.address().port}`, close: () => server.close() };
}
