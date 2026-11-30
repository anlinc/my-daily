import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { STORAGE_KEY, localDate } from './model.js';

const html = await readFile(new URL('./index.html', import.meta.url), 'utf8');
const sample = { id: 'one', title: 'A task', description: '', dueDate: '', priority: 2, status: 'in-progress', schedule: { date: '2026-11-30', period: 'morning' } };
let run = 0;

// Run the actual app event handlers with browser storage and DOM boundaries stubbed.
async function withApp({ raw = JSON.stringify([sample]), confirm = false, failWrite = false } = {}, check) {
  const globals = ['document', 'window', 'localStorage', 'setInterval'];
  const previous = new Map(globals.map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const elements = new Map([...html.matchAll(/id="([^"]+)"/g)].map(([, id]) => [id, {
    hidden: false, disabled: false, textContent: '', innerHTML: '', handlers: {},
    addEventListener(event, fn) { this.handlers[event] = fn; },
    focus() {},
  }]));
  const state = { raw, writes: 0, prompts: [], handlers: {} };
  globalThis.document = {
    querySelector(selector) {
      const element = elements.get(selector.slice(1));
      assert.ok(element, `Element exists: ${selector}`);
      return element;
    },
    querySelectorAll() { return []; },
    addEventListener(event, fn) { state.handlers[event] = fn; },
    body: { classList: { add() {}, remove() {}, toggle() {} } },
  };
  globalThis.window = {
    addEventListener() {},
    confirm(message) { state.prompts.push(message); return confirm; },
  };
  globalThis.localStorage = {
    getItem(key) { assert.equal(key, STORAGE_KEY); return state.raw; },
    setItem(key, value) {
      assert.equal(key, STORAGE_KEY);
      if (failWrite) throw new Error('Storage unavailable');
      state.raw = value;
      state.writes++;
    },
  };
  globalThis.setInterval = () => 0;
  try {
    await import(`./app.js?test=${++run}`);
    await check(elements, state);
  } finally {
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

test('Clear all cancellation leaves tasks and storage unchanged', async () => {
  await withApp({}, (elements, state) => {
    assert.equal(elements.get('clear-all').disabled, false);
    elements.get('clear-all').handlers.click();
    assert.equal(state.prompts.length, 1);
    assert.match(state.prompts[0], /Delete all 1 task\?.*clear My Day.*cannot be undone/);
    assert.equal(state.writes, 0);
    assert.deepEqual(JSON.parse(state.raw), [sample]);
    assert.equal(elements.get('task-count').textContent, '1 task');
  });
});
test('confirmed Clear all persists an empty list and clears both panes', async () => {
  await withApp({ confirm: true }, (elements, state) => {
    elements.get('clear-all').handlers.click();
    assert.deepEqual(JSON.parse(state.raw), []);
    assert.equal(state.writes, 1);
    assert.equal(elements.get('task-count').textContent, '0 tasks');
    assert.equal(elements.get('day-count').textContent, '0 planned');
    assert.ok(!elements.get('task-groups').innerHTML.includes('task-card'));
    assert.ok(!elements.get('schedule').innerHTML.includes('task-card'));
    assert.equal(elements.get('clear-all').disabled, true);
    assert.equal(elements.get('announcement').textContent, 'All tasks cleared.');
  });
});
test('failed Clear all preserves tasks and displays the storage error', async () => {
  await withApp({ confirm: true, failWrite: true }, (elements, state) => {
    elements.get('clear-all').handlers.click();
    assert.deepEqual(JSON.parse(state.raw), [sample]);
    assert.equal(state.writes, 0);
    assert.equal(elements.get('task-count').textContent, '1 task');
    assert.equal(elements.get('clear-all').disabled, false);
    assert.equal(elements.get('storage-warning').hidden, false);
    assert.match(elements.get('storage-warning').textContent, /could not be saved/);
  });
});
test('Clear all is disabled for empty or unreadable storage', async () => {
  for (const raw of ['[]', '{invalid']) {
    await withApp({ raw, confirm: true }, (elements, state) => {
      assert.equal(elements.get('clear-all').disabled, true);
      elements.get('clear-all').handlers.click();
      assert.equal(state.prompts.length, 0);
      assert.equal(state.writes, 0);
    });
  }
});

function dragAndDrop(state, { fromDay = true, period, status, cancel = false } = {}) {
  const card = {
    dataset: { taskId: sample.id },
    classList: { add() {} },
    closest(selector) { return selector === '.day-pane' && fromDay ? {} : null; },
  };
  state.handlers.dragstart({
    target: { closest(selector) { return selector === '[data-task-id]' ? card : null; } },
    dataTransfer: { setData() {} },
    preventDefault() {},
  });
  if (cancel) { state.handlers.dragend(); return; }
  const pane = { dataset: {}, classList: { add() {} } };
  const group = { dataset: { status }, classList: { add() {} } };
  const slot = { dataset: { period }, classList: { add() {} } };
  const event = {
    target: { closest(selector) {
      if (selector === '.tasks-pane') return period ? null : pane;
      if (selector === '[data-period], [data-status]') return period ? slot : status ? group : null;
      return null;
    } },
    preventDefault() {}, dataTransfer: {},
  };
  state.handlers.dragover(event);
  assert.equal(event.dataTransfer.dropEffect, 'move');
  state.handlers.drop(event);
}
test('dragging from My Day to Tasks removes only the schedule, including over another status group', async () => {
  for (const status of [undefined, 'done']) {
    const scheduled = { ...sample, schedule: { date: localDate(), period: 'morning' } };
    await withApp({ raw: JSON.stringify([scheduled]) }, (elements, state) => {
      assert.equal(elements.get('day-count').textContent, '1 planned');
      dragAndDrop(state, { status });
      assert.deepEqual(JSON.parse(state.raw), [{ ...scheduled, schedule: null }]);
      assert.equal(elements.get('day-count').textContent, '0 planned');
      assert.equal(elements.get('task-count').textContent, '1 task');
      assert.equal(elements.get('announcement').textContent, 'Task removed from My Day.');
    });
  }
});
test('dragging between day periods moves the task instead of removing it', async () => {
  await withApp({}, (_elements, state) => {
    dragAndDrop(state, { period: 'evening' });
    assert.deepEqual(JSON.parse(state.raw), [{ ...sample, schedule: { date: localDate(), period: 'evening' } }]);
  });
});
test('dragging within Tasks still changes status and preserves its schedule', async () => {
  await withApp({}, (_elements, state) => {
    dragAndDrop(state, { fromDay: false, status: 'done' });
    assert.deepEqual(JSON.parse(state.raw), [{ ...sample, status: 'done' }]);
  });
});
test('cancelled drag and failed unscheduling preserve the task and schedule', async () => {
  await withApp({}, (_elements, state) => {
    dragAndDrop(state, { cancel: true });
    assert.equal(state.writes, 0);
    assert.deepEqual(JSON.parse(state.raw), [sample]);
  });
  await withApp({ failWrite: true }, (elements, state) => {
    dragAndDrop(state);
    assert.equal(state.writes, 0);
    assert.deepEqual(JSON.parse(state.raw), [sample]);
    assert.equal(elements.get('storage-warning').hidden, false);
  });
});
