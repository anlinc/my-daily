import { DateTime, IANAZone } from 'luxon';

export const localDate = (date = new Date()) => DateTime.fromJSDate(date).toISODate();
export function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && DateTime.fromISO(value, { zone: 'UTC' }).isValid;
}
export function previousDay(day) {
  if (!validDate(day)) throw new Error('Choose a valid date.');
  return DateTime.fromISO(day, { zone: 'UTC' }).minus({ days: 1 }).toISODate();
}
export const validTimeZone = zone => typeof zone === 'string' && IANAZone.isValidZone(zone);
export const deviceTimeZone = () => DateTime.local().zoneName;
export const dateInZone = (time, zone) => DateTime.fromMillis(time, { zone }).toISODate();
export const nextMidnight = (time, zone) => DateTime.fromMillis(time, { zone }).plus({ days: 1 }).startOf('day').toMillis();
export const formatDayHeading = day => DateTime.fromISO(day).toLocaleString({ weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase();
export function formatDueDate(day, today) {
  if (day === today) return 'Today';
  const date = DateTime.fromISO(day);
  return date.toLocaleString({ month: 'short', day: 'numeric', ...(date.year !== DateTime.fromISO(today).year ? { year: 'numeric' } : {}) });
}
