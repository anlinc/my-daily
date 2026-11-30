import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { useToday } from './useToday.js';

afterEach(() => vi.useRealTimers());
test('changes the device-local day exactly at midnight', () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 10, 30, 23, 59, 59, 900));
  const { result, unmount } = renderHook(useToday);
  expect(result.current).toBe('2026-11-30');
  act(() => vi.advanceTimersByTime(100));
  expect(result.current).toBe('2026-12-01');
  unmount();
});
test('catches up when a sleeping device returns to the app', () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 10, 30, 12));
  const { result, unmount } = renderHook(useToday);
  act(() => { vi.setSystemTime(new Date(2026, 11, 3, 9)); window.dispatchEvent(new Event('focus')); });
  expect(result.current).toBe('2026-12-03');
  unmount();
});
