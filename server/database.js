import { DatabaseSync } from 'node:sqlite';
import { DateTime } from 'luxon';
import { mkdirSync, existsSync, readdirSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { createHash } from 'node:crypto';
import { readTasks, validDate, previousDay } from '../src/model.js';
import { validTimeZone } from '../src/dates.js';

export function openStore(filename = process.env.MY_DAILY_DB || join(homedir(), '.my-daily', 'tasks.sqlite')) {
  filename = resolve(filename);
  mkdirSync(dirname(filename), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(filename);
  const zoneListeners = new Set();
  db.exec(`PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, data TEXT NOT NULL, position INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS metadata (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL);
    INSERT OR IGNORE INTO metadata VALUES(1,0);
    CREATE TABLE IF NOT EXISTS migrations (hash TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS day_history (day TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS terminal_since (id TEXT PRIMARY KEY, since INTEGER NOT NULL);`);
  const terminal = task => ['done', 'wont-do'].includes(task.status);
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
    const remember = db.prepare('INSERT OR IGNORE INTO terminal_since VALUES(?,?)');
    const forget = db.prepare('DELETE FROM terminal_since WHERE id=?');
    tasks.forEach((task, index) => {
      insert.run(task.id, JSON.stringify(task), index);
      if (terminal(task)) remember.run(task.id, Date.now());
      else forget.run(task.id);
    });
    db.exec('DELETE FROM terminal_since WHERE id NOT IN (SELECT id FROM tasks)');
    db.exec('UPDATE metadata SET revision=revision+1 WHERE id=1');
  }
  function archivePast(day) {
    const current = read().tasks;
    const dates = new Set(current.filter(task => task.schedule?.date < day).map(task => task.schedule.date));
    // Record an empty yesterday as well; importing never falls back to an older day.
    dates.add(previousDay(day));
    const archive = db.prepare('INSERT OR REPLACE INTO day_history(day,data) VALUES(?,?)');
    for (const date of dates) {
      const previous = history(date);
      const ids = new Set(previous.map(task => task.id));
      const added = current.filter(task => task.schedule?.date === date && !ids.has(task.id));
      // Never rewrite a captured task. Late browser migrations may add missing IDs.
      if (added.length || !db.prepare('SELECT day FROM day_history WHERE day=?').get(date)) archive.run(date, JSON.stringify([...previous, ...added]));
    }
    const cleared = current.map(task => task.schedule?.date < day ? { ...task, schedule: null } : task);
    if (cleared.some((task, index) => task !== current[index])) replace(cleared);
  }
  function cleanupDue(day) {
    const lastDay = db.prepare('SELECT value FROM settings WHERE key=?').get('cleanupDay')?.value;
    return !lastDay || lastDay < day;
  }
  function cleanup(day) {
    if (!cleanupDue(day)) return;
    const cutoff = DateTime.fromISO(day, { zone: timeZone() || 'UTC' }).minus({ days: 7 }).toMillis();
    const expired = new Set(db.prepare('SELECT id FROM terminal_since WHERE since < ?').all(cutoff).map(row => row.id));
    const current = read().tasks;
    const kept = current.filter(task => !terminal(task) || !expired.has(task.id));
    if (kept.length !== current.length) replace(kept);
    db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)').run('cleanupDay', day);
  }
  function checkDay(day) { if (!validDate(day)) throw new Error('Choose a valid date.'); }
  function registerZone(zone) {
    if (zone === undefined) return;
    if (typeof zone !== 'string' || zone.length > 100) throw new Error('Choose a valid timezone.');
    if (!validTimeZone(zone)) throw new Error('Choose a valid timezone.');
    if (timeZone() !== zone) db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)').run('timeZone', zone);
  }
  function timeZone() { return db.prepare('SELECT value FROM settings WHERE key=?').get('timeZone')?.value || null; }
  function history(day) {
    checkDay(day);
    const row = db.prepare('SELECT data FROM day_history WHERE day=?').get(day);
    return row ? readTasks(row.data) : [];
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
  try {
    backup();
    // Old tasks have no completion date: start their retention period on upgrade.
    transaction(() => {
      const remember = db.prepare('INSERT OR IGNORE INTO terminal_since VALUES(?,?)');
      for (const task of read().tasks) if (terminal(task)) remember.run(task.id, Date.now());
    });
  } catch (error) { db.close(); throw error; }
  return {
    filename, read, timeZone, history, close: () => db.close(),
    onTimeZoneChange(listener) { zoneListeners.add(listener); return () => zoneListeners.delete(listener); },
    rollover(day, zone) {
      checkDay(day);
      // Back up before clearing schedules or deleting expired tasks.
      if (cleanupDue(day) || read().tasks.some(task => task.schedule?.date < day)) backup();
      const previousZone = timeZone();
      transaction(() => { registerZone(zone); archivePast(day); cleanup(day); });
      if (timeZone() !== previousZone) for (const listener of zoneListeners) listener();
      return read();
    },
    importYesterday(day) {
      checkDay(day); backup();
      return transaction(() => {
        archivePast(day);
        const snapshots = new Map(history(previousDay(day)).filter(task => ['not-started', 'in-progress', 'blocked'].includes(task.status)).map(task => [task.id, task]));
        let imported = 0;
        const tasks = read().tasks.map(task => {
          const snapshot = snapshots.get(task.id);
          if (!snapshot || !['not-started', 'in-progress', 'blocked'].includes(task.status) || (task.schedule && task.schedule.date >= day)) return task;
          imported++;
          return { ...task, schedule: { date: day, period: snapshot.schedule.period } };
        });
        if (imported) replace(tasks);
        return { ...read(), imported };
      });
    },
    write(input, revision, day) {
      const tasks = readTasks(JSON.stringify(input));
      if (day !== undefined) { checkDay(day); this.rollover(day); }
      // Back up before the first change of each day, including deletions.
      backup();
      return transaction(() => {
        if (revision !== read().revision) throw Object.assign(new Error('Tasks changed in another tab. Reloaded the latest tasks; please try again.'), { status: 409 });
        if (day && tasks.some(task => task.schedule?.date < day)) throw new Error('This schedule belongs to a past day. Reload the latest board before editing.');
        replace(tasks); return read();
      });
    },
    migrate(input, day) {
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
        if (day !== undefined) { checkDay(day); archivePast(day); }
        return read();
      });
    },
  };
}
