// @vitest-environment node
import { afterEach, expect, test } from 'vitest';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { openStore } from './database.js';
import { taskApi } from './api.js';

const roots = [];
const stores = [];
function setup() {
  const folder = mkdtempSync(join(tmpdir(), 'my-daily-')); roots.push(folder);
  const filename = join(folder, 'tasks.sqlite');
  const store = openStore(filename); stores.push(store);
  return { store, filename };
}
const task = (id = 'one') => ({ id, title: 'Keep my tasks', description: '**Markdown**', dueDate: '2026-12-15', priority: 0, status: 'in-progress', schedule: { date: '2026-11-30', period: 'all-day' } });
afterEach(() => { stores.splice(0).forEach(store => store.close()); roots.splice(0).forEach(folder => rmSync(folder, { recursive: true, force: true })); });
test('persists tasks across database and server restarts', () => {
  const { store, filename } = setup();
  expect(store.read()).toEqual({ tasks: [], revision: 0 });
  store.write([task()], 0);
  store.close(); stores.pop();
  const reopened = openStore(filename); stores.push(reopened);
  expect(reopened.read()).toEqual({ tasks: [task()], revision: 1 });
});
test('migration merges missing IDs, preserves existing edits, and cannot resurrect deleted tasks on retry', () => {
  const { store } = setup();
  store.write([task()], 0);
  store.migrate([{ ...task(), title: 'Stale title' }, task('two')]);
  expect(store.read().tasks).toEqual([task(), task('two')]);
  store.write([], store.read().revision);
  store.migrate([{ ...task(), title: 'Stale title' }, task('two')]);
  expect(store.read().tasks).toEqual([]);
});
test('rejects stale writes and invalid lists without modifying saved tasks', () => {
  const { store } = setup();
  store.write([task()], 0);
  expect(() => store.write([], 0)).toThrow('another tab');
  expect(() => store.write([task(), task()], 1)).toThrow('duplicate');
  expect(() => store.write([{ ...task(), priority: 9 }], 1)).toThrow('priority');
  expect(store.read()).toEqual({ tasks: [task()], revision: 1 });
});
test('creates a consistent backup before deletion', () => {
  const { store, filename } = setup();
  store.write([task()], 0); store.write([], 1);
  const files = readdirSync(`${filename}.backups`);
  expect(files).toHaveLength(1);
  const backup = new DatabaseSync(join(`${filename}.backups`, files[0]));
  expect(JSON.parse(backup.prepare('SELECT data FROM tasks').get().data)).toEqual(task());
  backup.close();
});
test('HTTP API validates writes, rejects cross-origin requests and survives a fresh client', async () => {
  const { store } = setup();
  const middleware = taskApi(store);
  const server = createServer((req, res) => middleware(req, res, () => { res.statusCode = 404; res.end(); }));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const write = (body, extra = {}) => fetch(`${base}/api/tasks`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...extra }, body: JSON.stringify(body) });
  try {
    expect((await write({ tasks: [task()], revision: 0 })).status).toBe(200);
    expect(await (await fetch(`${base}/api/tasks`)).json()).toEqual({ tasks: [task()], revision: 1 });
    expect((await write({ tasks: [], revision: 0 })).status).toBe(409);
    expect((await write({ tasks: [], revision: 1 }, { Origin: 'https://example.com' })).status).toBe(403);
    expect((await write({ tasks: 'bad', revision: 1 })).status).toBe(400);
    expect(store.read().tasks).toEqual([task()]);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});

test('service links persist after reopening an existing database', () => {
  const { store, filename } = setup();
  const linked = { ...task(), links: { github: 'https://github.com/anlinc/my-daily', confluence: 'https://team.atlassian.net/wiki/page', codex: 'codex://threads/example' } };
  store.write([task()], 0);
  store.write([linked], 1);
  store.close(); stores.pop();
  const reopened = openStore(filename); stores.push(reopened);
  expect(reopened.read().tasks).toEqual([linked]);
});

test('tags persist in SQLite and old tasks can be tagged without a schema migration', () => {
  const { store, filename } = setup();
  store.write([task()], 0);
  const tagged = { ...task(), tags: ['Engineering, Metrics', '日本語'] };
  store.write([tagged], 1); store.close(); stores.pop();
  const reopened = openStore(filename); stores.push(reopened);
  expect(reopened.read().tasks).toEqual([tagged]);
});
