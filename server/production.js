import express from 'express';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { openStore } from './database.js';
import { taskApi } from './api.js';
import { startDayClock } from './day-clock.js';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const store = openStore();
const stopDayClock = startDayClock(store);
const app = express();
app.disable('x-powered-by');
app.get('/api/health', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  try { store.read(); res.json({ app: 'my-daily', instance: process.env.MY_DAILY_INSTANCE || '', pid: process.pid }); }
  catch { res.status(503).json({ error: 'Database unavailable' }); }
});
app.use(taskApi(store));
app.use((_req, res, next) => { res.set('X-Content-Type-Options', 'nosniff'); next(); });
app.use(express.static(root, {
  dotfiles: 'ignore', fallthrough: false,
  setHeaders(res, path) { res.setHeader('Cache-Control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'); },
}));
app.use((error, _req, res, _next) => res.status(error.status || 500).type('text').send(error.status === 404 ? 'Not found' : 'Request failed'));
const server = createServer(app);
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
