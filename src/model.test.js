import { test } from 'vitest';
import assert from 'node:assert/strict';
import { localDate, readTasks, putTask, scheduleTask, deleteTask } from './model.js';
const task = (overrides = {}) => ({ id: 'task-1', title: 'Plan the week', description: 'Make some space.', dueDate: '2026-11-30', priority: 2, status: 'not-started', schedule: null, ...overrides });

test('create, update status, and round-trip through storage without duplicates', () => {
  let tasks = putTask([], task({ title: '  Plan the week  ' }));
  assert.equal(tasks[0].title, 'Plan the week');
  tasks = putTask(tasks, { ...tasks[0], status: 'in-progress', priority: 0 });
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].status, 'in-progress');
  assert.deepEqual(readTasks(JSON.stringify(tasks)), tasks);
  assert.deepEqual(readTasks(null), []);
});
test('schedule and move one task without duplicating it or changing its status', () => {
  const original = [task()];
  const scheduled = scheduleTask(original, 'task-1', 'morning', '2026-11-30');
  const moved = scheduleTask(scheduled, 'task-1', 'evening', '2026-11-30');
  assert.deepEqual(moved[0].schedule, { date: '2026-11-30', period: 'evening' });
  assert.equal(moved.length, 1);
  assert.equal(moved[0].status, 'not-started');
  assert.equal(original[0].schedule, null);
  assert.equal(scheduleTask(moved, 'task-1', '', '2026-11-30')[0].schedule, null);
});
test('schedules are date-specific, and deletion removes the scheduled task', () => {
  const tasks = scheduleTask([task(), task({ id: 'task-2' })], 'task-1', 'afternoon', '2026-11-30');
  assert.equal(tasks.filter(t => t.schedule?.date === '2026-12-01').length, 0);
  assert.deepEqual(deleteTask(tasks, 'task-1'), [task({ id: 'task-2' })]);
  assert.deepEqual(scheduleTask(tasks, 'unknown', 'morning', '2026-11-30'), tasks);
});
test('all four statuses and priorities are supported', () => {
  for (const status of ['not-started', 'in-progress', 'done', 'wont-do']) {
    for (const priority of [0, 1, 2, 3]) assert.equal(putTask([], task({ status, priority }))[0].status, status);
  }
});
test('invalid data is rejected instead of silently discarding stored tasks', () => {
  for (const changes of [{ title: ' ' }, { priority: -1 }, { priority: 4 }, { priority: 1.5 }, { status: 'unknown' }, { dueDate: '2026-02-30' }, { dueDate: 'wrong' }, { description: null }, { schedule: { date: '2026-11-30', period: 'night' } }, { schedule: { date: 'no', period: 'morning' } }]) {
    assert.throws(() => putTask([], task(changes)));
  }
  for (const raw of ['{broken', '{}', '[null]', JSON.stringify([task(), task()])]) assert.throws(() => readTasks(raw));
  assert.equal(putTask([], task({ dueDate: '' }))[0].dueDate, '');
  assert.equal(putTask([], task({ dueDate: '2028-02-29' }))[0].dueDate, '2028-02-29');
});
test('local dates use local calendar fields rather than UTC serialization', () => {
  assert.equal(localDate(new Date(2026, 0, 2, 0, 15)), '2026-01-02');
});

test('all-day scheduling survives storage and can move to a period or be removed', () => {
  const allDay = scheduleTask([task()], 'task-1', 'all-day', '2026-11-30');
  assert.deepEqual(readTasks(JSON.stringify(allDay)), allDay);
  assert.deepEqual(allDay[0].schedule, { date: '2026-11-30', period: 'all-day' });
  const moved = scheduleTask(allDay, 'task-1', 'afternoon', '2026-11-30');
  assert.equal(moved[0].schedule.period, 'afternoon');
  assert.equal(scheduleTask(allDay, 'task-1', '', '2026-11-30')[0].schedule, null);
});


test('optional service links survive updates, scheduling, and storage', () => {
  const links = { github: 'https://github.com/anlinc/my-daily', confluence: 'https://team.atlassian.net/wiki/page', codex: 'codex://threads/example' };
  const tasks = putTask([], task({ links }));
  assert.deepEqual(readTasks(JSON.stringify(tasks))[0].links, links);
  assert.deepEqual(scheduleTask(tasks, 'task-1', 'all-day', '2026-11-30')[0].links, links);
  assert.deepEqual(putTask(tasks, { ...tasks[0], status: 'done' })[0].links, links);
  assert.equal(putTask(tasks, { ...tasks[0], links: { github: '', confluence: '', codex: '' } })[0].links, undefined);
  assert.equal(putTask([], task({ links: { github: '  https://github.com/anlinc/my-daily  ' } }))[0].links.github, links.github);
});
test('rejects unsafe link schemes, malformed links, and invalid link objects', () => {
  for (const links of [null, [], 'https://github.com', { github: 42 }, { github: 'javascript:alert(1)' }, { confluence: 'data:text/html,hello' }, { codex: 'file:///etc/passwd' }, { github: 'codex://threads/example' }, { github: '/relative' }, { codex: 'not a url' }, { github: 'https://user:password@example.com' }, { github: 'https://github.com/' + 'a'.repeat(2048) }]) {
    assert.throws(() => putTask([], task({ links })));
  }
  assert.equal(putTask([], task())[0].links, undefined);
});
