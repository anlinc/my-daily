import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { useTasks } from './useTasks.js';
import { STORAGE_KEY } from '../model.js';

const task = { id: 'legacy', title: 'From my browser', description: '', dueDate: '', priority: 2, status: 'not-started', schedule: null };
const reply = (data, status = 200) => ({ ok: status < 400, status, json: async () => data });
test('migrates existing browser tasks only after SQLite acknowledges them', async () => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify([task]));
  const fetch = vi.fn(async (url, options) => {
    if (url === '/api/migrate') {
      expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull();
      expect(JSON.parse(options.body)).toEqual({ tasks: [task] });
      return reply({ tasks: [task], revision: 1 });
    }
    return reply({ tasks: [], revision: 0 });
  });
  vi.stubGlobal('fetch', fetch);
  const { result } = renderHook(useTasks);
  await waitFor(() => expect(result.current.readOnly).toBe(false));
  expect(result.current.tasks).toEqual([task]);
  expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
});
test('retains browser data if migration fails and still loads SQLite tasks', async () => {
  const raw = JSON.stringify([task]); localStorage.setItem(STORAGE_KEY, raw);
  vi.stubGlobal('fetch', vi.fn(async url => {
    if (url === '/api/migrate') throw new Error('Network unavailable');
    return reply({ tasks: [], revision: 0 });
  }));
  const { result } = renderHook(useTasks);
  await waitFor(() => expect(result.current.readOnly).toBe(false));
  expect(result.current.warning).toContain('could not be migrated');
  expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
});
test('invalid browser data is preserved while server tasks remain usable', async () => {
  localStorage.setItem(STORAGE_KEY, '{bad');
  vi.stubGlobal('fetch', vi.fn(async () => reply({ tasks: [task], revision: 2 })));
  const { result } = renderHook(useTasks);
  await waitFor(() => expect(result.current.readOnly).toBe(false));
  expect(result.current.tasks).toEqual([task]);
  expect(localStorage.getItem(STORAGE_KEY)).toBe('{bad');
  expect(result.current.warning).toContain('browser copy is unchanged');
});
test('a stale write loads current server tasks and reports the conflict', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url, options) => options.method === 'PUT'
    ? reply({ tasks: [task], revision: 2, error: 'Tasks changed in another tab.' }, 409)
    : reply({ tasks: [], revision: 1 })));
  const { result } = renderHook(useTasks);
  await waitFor(() => expect(result.current.readOnly).toBe(false));
  let saved;
  await act(async () => { saved = await result.current.commit(() => [], 'Cleared'); });
  expect(saved).toBe(false);
  expect(result.current.tasks).toEqual([task]);
  expect(result.current.warning).toContain('another tab');
});

test('validation errors during a drop preserve tasks and show a warning without sending a write', async () => {
  const fetch = vi.fn(async () => reply({ tasks: [task], revision: 1 }));
  vi.stubGlobal('fetch', fetch);
  const { result } = renderHook(useTasks);
  await waitFor(() => expect(result.current.readOnly).toBe(false));
  const before = fetch.mock.calls.length;
  let saved;
  await act(async () => { saved = await result.current.commit(() => { throw new Error('Use at most 20 tags per task.'); }, 'Tagged'); });
  expect(saved).toBe(false);
  expect(result.current.tasks).toEqual([task]);
  expect(result.current.warning).toContain('at most 20 tags');
  expect(result.current.readOnly).toBe(false);
  expect(fetch.mock.calls.length).toBe(before);
});
