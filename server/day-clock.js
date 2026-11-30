import { Cron } from 'croner';
import { dateInZone } from '../src/dates.js';
export { dateInZone, nextMidnight } from '../src/dates.js';

export function startDayClock(store) {
  let job, lastZone, lastDay;
  function refresh() {
    try {
      const zone = store.timeZone();
      if (!zone) return;
      if (zone !== lastZone) {
        job?.stop();
        job = new Cron('0 0 * * *', { timezone: zone, unref: true }, refresh);
        lastZone = zone;
      }
      const day = dateInZone(Date.now(), zone);
      if (day !== lastDay) { store.rollover(day); lastDay = day; }
    } catch (error) { console.error('Daily schedule rollover failed:', error.message); }
  }
  const unsubscribe = store.onTimeZoneChange?.(refresh);
  refresh();
  // Catch up after suspension or a timezone change from another server process.
  const check = setInterval(refresh, 30_000);
  check.unref?.();
  return () => { job?.stop(); clearInterval(check); unsubscribe?.(); };
}
