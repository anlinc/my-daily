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
    const malformed = await fetch(`${base}/api/tasks`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{broken' });
    expect(malformed.status).toBe(400);
    expect(await malformed.json()).toEqual({ error: 'Invalid JSON.' });
    expect((await fetch(`${base}/api/tasks`, { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: '{}' })).status).toBe(415);
    expect(store.read().tasks).toEqual([task()]);
    const rollover = await fetch(`${base}/api/day/rollover`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date: '2026-12-01', timeZone: 'America/New_York' }) });
    expect(rollover.status).toBe(200);
    expect((await rollover.json()).tasks[0].schedule).toBeNull();
    expect(await (await fetch(`${base}/api/days/2026-11-30`)).json()).toEqual({ tasks: [task()] });
    const imported = await fetch(`${base}/api/day/import`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date: '2026-12-01' }) });
    expect((await imported.json()).imported).toBe(1);
    expect((await fetch(`${base}/api/days/invalid`)).status).toBe(400);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});

test('service links persist after reopening an existing database', () => {
  const { store, filename } = setup();
  const linked = { ...task(), status: 'blocked', links: { other: 'https://example.com/notes', github: 'https://github.com/anlinc/my-daily', confluence: 'https://team.atlassian.net/wiki/page', codex: 'codex://threads/example' } };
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

test('midnight archives the whole board once, clears past schedules, and survives restarts', () => {
  const { store, filename } = setup();
  const items = ['not-started', 'in-progress', 'done', 'wont-do'].map((status, i) => ({ ...task(String(i)), status, schedule: { date: '2026-11-30', period: ['morning', 'afternoon', 'evening', 'all-day'][i] } }));
  const future = { ...task('future'), schedule: { date: '2026-12-05', period: 'morning' } };
  store.write([...items, future], 0);
  const rolled = store.rollover('2026-12-01', 'America/New_York');
  expect(store.history('2026-11-30')).toEqual(items);
  expect(rolled.tasks.slice(0, 4).every(task => task.schedule === null)).toBe(true);
  expect(rolled.tasks[4]).toEqual(future);
  expect(store.rollover('2026-12-01').revision).toBe(rolled.revision);
  store.write(rolled.tasks.map(task => ({ ...task, title: 'Changed later' })), rolled.revision);
  expect(store.history('2026-11-30')).toEqual(items);
  store.close(); stores.pop();
  const reopened = openStore(filename); stores.push(reopened);
  expect(reopened.timeZone()).toBe('America/New_York');
  expect(reopened.history('2026-11-30')).toEqual(items);
});
test('imports yesterday’s unfinished tasks with current details and original periods, without duplicates', () => {
  const { store } = setup();
  const items = ['not-started', 'in-progress', 'done', 'wont-do'].map((status, i) => ({ ...task(String(i)), status, schedule: { date: '2026-11-30', period: ['morning', 'all-day', 'afternoon', 'evening'][i] } }));
  store.write(items, 0); store.rollover('2026-12-01');
  const edited = store.read(); edited.tasks[0].title = 'Current title';
  store.write(edited.tasks, edited.revision);
  const imported = store.importYesterday('2026-12-01');
  expect(imported.imported).toBe(2);
  expect(imported.tasks[0]).toMatchObject({ title: 'Current title', schedule: { date: '2026-12-01', period: 'morning' } });
  expect(imported.tasks[1].schedule).toEqual({ date: '2026-12-01', period: 'all-day' });
  expect(imported.tasks[2].schedule).toBeNull(); expect(imported.tasks[3].schedule).toBeNull();
  expect(store.importYesterday('2026-12-01')).toMatchObject({ imported: 0, revision: imported.revision });
});
test('import skips deleted, newly completed, already planned, and future-scheduled tasks', () => {
  const { store } = setup();
  const items = Array.from({ length: 5 }, (_, i) => ({ ...task(String(i)), status: 'not-started' }));
  store.write(items, 0); store.rollover('2026-12-01');
  const current = store.read();
  const changed = current.tasks.filter(task => task.id !== '0').map(task => task.id === '1' ? { ...task, status: 'done' } : task.id === '2' ? { ...task, schedule: { date: '2026-12-01', period: 'evening' } } : task.id === '3' ? { ...task, schedule: { date: '2026-12-02', period: 'morning' } } : task);
  store.write(changed, current.revision);
  expect(store.importYesterday('2026-12-01').imported).toBe(1);
  expect(store.read().tasks.find(task => task.id === '2').schedule.period).toBe('evening');
  expect(store.read().tasks.find(task => task.id === '3').schedule.date).toBe('2026-12-02');
});
test('catch-up archives older dates but only imports the immediately previous day', () => {
  const { store } = setup(); store.write([task()], 0);
  store.rollover('2026-12-03');
  expect(store.history('2026-11-30')).toEqual([task()]);
  expect(store.history('2026-12-02')).toEqual([]);
  expect(store.importYesterday('2026-12-03').imported).toBe(0);
});
test('rollover and stale writes cannot overwrite the archive or restore an old schedule', () => {
  const { store } = setup(); store.write([task()], 0);
  expect(() => store.write([{ ...task(), title: 'Stale edit' }], 1, '2026-12-01')).toThrow('another tab');
  expect(store.history('2026-11-30')).toEqual([task()]);
  expect(store.read().tasks[0].schedule).toBeNull();
});
test('legacy migration preserves missing archived tasks even after an empty day was recorded', () => {
  const { store } = setup(); store.rollover('2026-12-01');
  store.migrate([task()], '2026-12-01');
  expect(store.history('2026-11-30')).toEqual([task()]);
  expect(store.read().tasks[0].schedule).toBeNull();
  store.migrate([task()], '2026-12-01');
  expect(store.history('2026-11-30')).toHaveLength(1);
});

test.each([
  ['blocked', 'blocked', 1],
  ['blocked', 'in-progress', 1],
  ['in-progress', 'blocked', 1],
  ['blocked', 'done', 0],
  ['blocked', 'wont-do', 0],
])('yesterday import handles %s tasks now marked %s', (archivedStatus, currentStatus, count) => {
  const { store } = setup();
  const archived = { ...task(), status: archivedStatus, links: { other: 'https://example.com/notes' } };
  store.write([archived], 0); store.rollover('2026-12-01');
  expect(store.history('2026-11-30')).toEqual([archived]);
  const current = store.read();
  store.write([{ ...current.tasks[0], status: currentStatus }], current.revision);
  const imported = store.importYesterday('2026-12-01');
  expect(imported.imported).toBe(count);
  expect(imported.tasks[0]).toMatchObject({
    status: currentStatus, links: archived.links,
    schedule: count ? { date: '2026-12-01', period: 'all-day' } : null,
  });
  expect(store.importYesterday('2026-12-01')).toMatchObject({ imported: 0, revision: imported.revision });
});
