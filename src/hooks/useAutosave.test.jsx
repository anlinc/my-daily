import { act, renderHook } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { useAutosave } from './useAutosave.js';

const task = { id: 'one', title: 'Original', description: '', dueDate: '', priority: 2, status: 'not-started', schedule: null };
test('serializes in-flight saves and follows up with the latest edits and expected version', async () => {
  let release;
  const onSave = vi.fn().mockImplementationOnce(() => new Promise(resolve => { release = resolve; })).mockResolvedValue(true);
  const { result, rerender } = renderHook(({ value }) => useAutosave({ value, task, onSave }), { initialProps: { value: task } });
  const first = { ...task, title: 'First edit' };
  rerender({ value: first });
  let job;
  await act(async () => { job = result.current.flush(); await Promise.resolve(); });
  expect(onSave).toHaveBeenCalledTimes(1);
  rerender({ value: { ...task, title: 'Second edit' } });
  const latest = { ...task, title: 'Latest edit', description: 'Also changed' };
  rerender({ value: latest });
  await act(async () => { release(true); await job; });
  expect(onSave).toHaveBeenCalledTimes(2);
  expect(onSave.mock.calls[0]).toEqual([first, task]);
  expect(onSave.mock.calls[1]).toEqual([latest, first]);
  expect(result.current.status).toBe('saved');
});
test('stopping for deletion drains the active save and cancels further queued edits', async () => {
  let release;
  const onSave = vi.fn(() => new Promise(resolve => { release = resolve; }));
  const { result, rerender } = renderHook(({ value }) => useAutosave({ value, task, onSave }), { initialProps: { value: task } });
  rerender({ value: { ...task, title: 'First edit' } });
  let job;
  await act(async () => { job = result.current.flush(); await Promise.resolve(); });
  rerender({ value: { ...task, title: 'Later edit' } });
  await act(async () => { const stopped = result.current.stop(); release(true); await stopped; await job; });
  expect(onSave).toHaveBeenCalledTimes(1);
});
test('invalid edits stay unsaved without issuing a request', async () => {
  const onSave = vi.fn().mockResolvedValue(true);
  const { result, rerender } = renderHook(({ value }) => useAutosave({ value, task, onSave }), { initialProps: { value: task } });
  rerender({ value: { ...task, title: '' } });
  let saved;
  await act(async () => { saved = await result.current.flush(); });
  expect(saved).toBe(false);
  expect(onSave).not.toHaveBeenCalled();
  expect(result.current.error).toContain('title');
});

test('equivalent task objects do not trigger a save because of property ordering', async () => {
  const onSave = vi.fn().mockResolvedValue(true);
  const { result, rerender } = renderHook(({ value }) => useAutosave({ value, task, onSave }), { initialProps: { value: task } });
  rerender({ value: Object.fromEntries(Object.entries(task).reverse()) });
  await act(async () => { expect(await result.current.flush()).toBe(true); });
  expect(onSave).not.toHaveBeenCalled();
});
