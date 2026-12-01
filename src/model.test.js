import { test } from 'vitest';
import assert from 'node:assert/strict';
import { STATUSES, localDate, readTasks, putTask, scheduleTask, deleteTask, normalizeTags, groupTasksByTag, assignTaskGroup } from './model.js';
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
test('all statuses and priorities are supported', () => {
  for (const { id: status } of STATUSES) {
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
  for (const links of [null, 'https://github.com', { github: 42 }, { github: 'javascript:alert(1)' }, { confluence: 'data:text/html,hello' }, { codex: 'file:///etc/passwd' }, { github: 'codex://threads/example' }, { github: '/relative' }, { codex: 'not a url' }, { github: 'https://user:password@example.com' }, { github: 'https://github.com/' + 'a'.repeat(2048) }]) {
    assert.throws(() => putTask([], task({ links })));
  }
  assert.equal(putTask([], task())[0].links, undefined);
});


test('normalizes arbitrary text tags and preserves them through updates and storage', () => {
  assert.deepEqual(normalizeTags([' Work ', 'work', '', 'Engineering, Metrics', '日本語', '<script>']), ['Work', 'Engineering, Metrics', '日本語', '<script>']);
  const tagged = putTask([], task({ tags: ['Work', 'Personal'] }));
  assert.deepEqual(readTasks(JSON.stringify(tagged)), tagged);
  assert.deepEqual(scheduleTask(tagged, 'task-1', 'all-day', '2026-11-30')[0].tags, ['Work', 'Personal']);
  assert.equal(putTask(tagged, { ...tagged[0], tags: [] })[0].tags, undefined);
  for (const tags of [null, 'Work', [42], ['x'.repeat(81)], Array.from({ length: 21 }, (_, i) => String(i))]) assert.throws(() => normalizeTags(tags));
});
test('groups by case-insensitive tags, sorts by status and priority, and separates untagged', () => {
  const items = [task({ id: 'done', status: 'done', priority: 0, tags: ['Work'] }), task({ id: 'urgent', priority: 0, tags: ['work', 'Personal'] }), task({ id: 'normal', tags: ['Work'] }), task({ id: 'none' }), task({ id: 'named', tags: ['Untagged'] })];
  const groups = groupTasksByTag(items);
  assert.deepEqual(groups.map(group => group.key), ['tag:personal', 'tag:untagged', 'tag:work', 'untagged']);
  assert.deepEqual(groups.find(group => group.key === 'tag:work').tasks.map(item => item.id), ['urgent', 'normal', 'done']);
  assert.equal(items[0].id, 'done');
  assert.deepEqual(groupTasksByTag([]), [{ key: 'untagged', label: 'Untagged', tasks: [] }]);
});

test('group drops add a tag without duplicates, preserve tags for status-only drops, and clear for Untagged', () => {
  const original = task({ tags: ['Work'] });
  const tagged = assignTaskGroup([original], original.id, 'in-progress', 'Personal');
  assert.deepEqual(tagged[0].tags, ['Work', 'Personal']);
  assert.equal(tagged[0].status, 'in-progress');
  assert.deepEqual(assignTaskGroup(tagged, original.id, 'done', 'personal')[0].tags, ['Work', 'Personal']);
  assert.deepEqual(assignTaskGroup(tagged, original.id, 'done')[0].tags, ['Work', 'Personal']);
  assert.equal(assignTaskGroup(tagged, original.id, 'done', null)[0].tags, undefined);
  assert.equal(original.status, 'not-started');
  assert.deepEqual(original.tags, ['Work']);
});

test('Other links accept web URLs and reject unsafe or app-specific schemes', () => {
  const linked = putTask([], task({ status: 'blocked', links: { other: ' https://example.com/notes ' } }));
  assert.equal(readTasks(JSON.stringify(linked))[0].links.other, 'https://example.com/notes');
  for (const other of ['javascript:alert(1)', 'data:text/html,test', 'codex://threads/example', '/relative']) assert.throws(() => putTask([], task({ links: { other } })));
});


test('labeled links support repeated categories, Slack URLs and storage round trips', () => {
  const links = [
    { type: 'slack', label: ' Discussion ', url: ' https://team.slack.com/archives/C123/p456 ' },
    { type: 'slack', label: 'Channel', url: 'slack://channel?team=T1&id=C1' },
    { type: 'codex', label: '', url: 'codex://threads/session' },
  ];
  const saved = putTask([], task({ links }));
  assert.deepEqual(saved[0].links, [{ type: 'slack', label: 'Discussion', url: 'https://team.slack.com/archives/C123/p456' }, links[1], { ...links[2], label: 'Codex' }]);
  assert.deepEqual(readTasks(JSON.stringify(saved)), saved);
  assert.deepEqual(scheduleTask(saved, 'task-1', 'morning', '2026-11-30')[0].links, saved[0].links);
  assert.equal(putTask(saved, { ...saved[0], links: [] })[0].links, undefined);
});
test('rejects malformed labeled links and unsafe schemes', () => {
  const valid = { type: 'slack', label: 'Chat', url: 'https://team.slack.com/' };
  for (const link of [null, 'bad', { ...valid, type: 'unknown' }, { ...valid, label: 42 }, { ...valid, label: 'x'.repeat(81) }, { ...valid, url: 'javascript:alert(1)' }, { ...valid, url: 'codex://threads/one' }, { ...valid, type: 'other', url: 'slack://channel' }, { ...valid, url: 'https://user:password@example.com' }]) {
    assert.throws(() => putTask([], task({ links: [link] })));
  }
  assert.throws(() => putTask([], task({ links: Array(21).fill(valid) })));
});
