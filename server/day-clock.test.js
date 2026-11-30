// @vitest-environment node
import { afterEach, expect, test, vi } from 'vitest';
import { dateInZone, nextMidnight, startDayClock } from './day-clock.js';

afterEach(() => vi.useRealTimers());
test('uses the device timezone rather than the server date', () => {
  const time = Date.parse('2026-12-01T02:00:00Z');
  expect(dateInZone(time, 'America/New_York')).toBe('2026-11-30');
  expect(dateInZone(time, 'Asia/Tokyo')).toBe('2026-12-01');
});
test('finds exact midnight across 23-hour and 25-hour daylight saving days', () => {
  expect(nextMidnight(Date.parse('2026-03-08T05:00:00Z'), 'America/New_York')).toBe(Date.parse('2026-03-09T04:00:00Z'));
  expect(nextMidnight(Date.parse('2026-11-01T04:00:00Z'), 'America/New_York')).toBe(Date.parse('2026-11-02T05:00:00Z'));
});
test('workspace scheduler rolls at device midnight without a connected browser', () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-01T04:59:59Z'));
  const store = { timeZone: () => 'America/New_York', rollover: vi.fn() };
  const stop = startDayClock(store);
  expect(store.rollover).toHaveBeenLastCalledWith('2026-11-30');
  vi.advanceTimersByTime(1000);
  expect(store.rollover).toHaveBeenLastCalledWith('2026-12-01');
  expect(store.rollover).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(60000);
  expect(store.rollover).toHaveBeenCalledTimes(2);
  stop();
});

test('arms midnight immediately when the browser first supplies its timezone', () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-01T04:59:59Z'));
  let zone = null, changed;
  const unsubscribe = vi.fn();
  const store = { timeZone: () => zone, rollover: vi.fn(), onTimeZoneChange: listener => { changed = listener; return unsubscribe; } };
  const stop = startDayClock(store);
  expect(store.rollover).not.toHaveBeenCalled();
  zone = 'America/New_York'; changed();
  vi.advanceTimersByTime(1000);
  expect(store.rollover).toHaveBeenLastCalledWith('2026-12-01');
  stop(); expect(unsubscribe).toHaveBeenCalledOnce();
});
