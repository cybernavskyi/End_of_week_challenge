// PURPOSE: Serve a production build of Soapway the way the published site does: under /soapway/,
//          file names matched exactly, anything else a 404 that is remembered in `outside`. The
//          build is read into memory first, so a build running at the same time changes nothing.
// USAGE:   node scripts/serve.mjs [--port 5351] [--dir dist]     (blocks; Ctrl-C stops it)
//          import { startServer } from './serve.mjs';  const s = await startServer();  await s.close();
// VERSION HISTORY:
//   1.0  2026-12-25  Initial release.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PREFIX = '/soapway/';
const root = join(import.meta.dirname, '..');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
};

export async function startServer({ dir = join(root, 'dist'), port = 0 } = {}) {
  const source = resolve(dir);
  if (!existsSync(join(source, 'index.html'))) throw new Error('no index.html in the build folder: run "npm run build" first');
  const files = new Map();
  for (const entry of readdirSync(source, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile()) continue;
    const full = join(entry.parentPath, entry.name);
    files.set(relative(source, full).replaceAll('\\', '/'), readFileSync(full));
  }
  const outside = [];
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
    if (path === PREFIX.slice(0, -1)) return void res.writeHead(301, { location: PREFIX }).end();
    if (!path.startsWith(PREFIX)) outside.push(path);
    const name = path.slice(PREFIX.length) || 'index.html';
    const body = path.startsWith(PREFIX) ? files.get(name) : undefined;
    if (!body) return void res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
    res.writeHead(200, { 'content-type': TYPES[extname(name)] ?? 'application/octet-stream', 'content-length': body.length, 'cache-control': 'no-cache' });
    res.end(body);
  });
  await new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', done);
  });
  return {
    url: `http://127.0.0.1:${server.address().port}${PREFIX}`,
    outside,
    close: () => {
      server.closeAllConnections?.();
      return new Promise((done) => server.close(() => done()));
    },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
  const server = await startServer({ dir: resolve(root, arg('dir', 'dist')), port: Number(arg('port', 5351)) });
  console.log(`serving ${server.url}`);
}
