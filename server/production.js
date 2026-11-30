import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStore } from './database.js';
import { taskApi } from './api.js';
import { startDayClock } from './day-clock.js';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const store = openStore();
const api = taskApi(store);
const stopDayClock = startDayClock(store);
const instance = process.env.MY_DAILY_INSTANCE || '';
const server = createServer((req, res) => {
  if (req.url === '/api/health' && req.method === 'GET') {
    res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
    try { store.read(); res.end(JSON.stringify({ app: 'my-daily', instance, pid: process.pid })); }
    catch { res.statusCode = 503; res.end(JSON.stringify({ error: 'Database unavailable' })); }
    return;
  }
  api(req, res, async () => {
    try {
      if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405, { Allow: 'GET, HEAD' }); res.end(); return; }
      const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      const filename = resolve(root, `.${pathname === '/' ? '/index.html' : pathname}`);
      if (!filename.startsWith(root.endsWith(sep) ? root : root + sep) || pathname.split('/').some(part => part.startsWith('.'))) { res.writeHead(404); res.end(); return; }
      if (!(await stat(filename)).isFile()) { res.writeHead(404); res.end(); return; }
      const content = await readFile(filename);
      res.writeHead(200, { 'Content-Type': types[extname(filename)] || 'application/octet-stream', 'Content-Length': content.length, 'Cache-Control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      res.end(req.method === 'HEAD' ? undefined : content);
    } catch (error) { res.statusCode = error instanceof URIError ? 400 : 404; res.end(); }
  }).catch(error => { console.error(error); if (!res.headersSent) res.writeHead(500); res.end(); });
});
server.on('error', error => { console.error(`Could not start MY DAILY: ${error.message}`); stopDayClock(); store.close(); process.exitCode = 1; });
server.listen(Number(process.env.PORT || 3000), '127.0.0.1', () => {
  console.log(`MY DAILY is ready at http://localhost:${server.address().port}`);
  console.log(`Task database: ${store.filename}`);
});
let stopping = false;
function stop() {
  if (stopping) return; stopping = true;
  stopDayClock();
  server.close(() => { store.close(); process.exit(0); });
  server.closeIdleConnections();
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', stop); process.on('SIGINT', stop);
