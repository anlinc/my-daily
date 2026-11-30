import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, existsSync, readdirSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { createHash } from 'node:crypto';
import { readTasks } from '../src/model.js';

export function openStore(filename = process.env.MY_DAILY_DB || join(homedir(), '.my-daily', 'tasks.sqlite')) {
  filename = resolve(filename);
  mkdirSync(dirname(filename), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, data TEXT NOT NULL, position INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS metadata (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL);
    INSERT OR IGNORE INTO metadata VALUES(1,0);
    CREATE TABLE IF NOT EXISTS migrations (hash TEXT PRIMARY KEY);`);
  function read() {
    return { tasks: db.prepare('SELECT data FROM tasks ORDER BY position').all().map(row => JSON.parse(row.data)), revision: db.prepare('SELECT revision FROM metadata WHERE id=1').get().revision };
  }
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  function replace(tasks) {
    db.exec('DELETE FROM tasks');
    const insert = db.prepare('INSERT INTO tasks VALUES(?,?,?)');
    tasks.forEach((task, index) => insert.run(task.id, JSON.stringify(task), index));
    db.exec('UPDATE metadata SET revision=revision+1 WHERE id=1');
  }
  function backup() {
    if (!read().tasks.length) return;
    const folder = `${filename}.backups`;
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    const target = join(folder, `${new Date().toISOString().slice(0,10)}.sqlite`);
    if (!existsSync(target)) db.prepare('VACUUM INTO ?').run(target);
    const files = readdirSync(folder).filter(name => /^\d{4}-\d\d-\d\d\.sqlite$/.test(name)).sort();
    files.slice(0, -7).forEach(name => unlinkSync(join(folder, name)));
  }
  try { backup(); } catch (error) { db.close(); throw error; }
  return {
    filename, read, close: () => db.close(),
    write(input, revision) {
      const tasks = readTasks(JSON.stringify(input));
      // Back up before the first change of each day, including deletions.
      backup();
      return transaction(() => {
        if (revision !== read().revision) throw Object.assign(new Error('Tasks changed in another tab. Reloaded the latest tasks; please try again.'), { status: 409 });
        replace(tasks); return read();
      });
    },
    migrate(input) {
      const tasks = readTasks(JSON.stringify(input));
      const hash = createHash('sha256').update(JSON.stringify(tasks)).digest('hex');
      backup();
      return transaction(() => {
        if (!db.prepare('SELECT hash FROM migrations WHERE hash=?').get(hash)) {
          const current = read().tasks;
          const ids = new Set(current.map(task => task.id));
          replace([...current, ...tasks.filter(task => !ids.has(task.id))]);
          db.prepare('INSERT INTO migrations VALUES(?)').run(hash);
        }
        return read();
      });
    },
  };
}
