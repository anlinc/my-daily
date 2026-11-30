export function dateInZone(time, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(time);
  const field = type => parts.find(part => part.type === type).value;
  return `${field('year')}-${field('month')}-${field('day')}`;
}

// Search for the next local date boundary, including 23/25-hour DST days.
export function nextMidnight(time, timeZone) {
  const day = dateInZone(time, timeZone);
  let low = time, high = time + 27 * 60 * 60 * 1000;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (dateInZone(middle, timeZone) === day) low = middle;
    else high = middle;
  }
  return high;
}

export function startDayClock(store) {
  let timer, lastZone, lastDay;
  function tick() {
    clearTimeout(timer);
    try {
      const zone = store.timeZone();
      if (!zone) return;
      const now = Date.now();
      const day = dateInZone(now, zone);
      store.rollover(day);
      lastZone = zone; lastDay = day;
      timer = setTimeout(tick, Math.max(1, nextMidnight(now, zone) - Date.now()));
      timer.unref?.();
    } catch (error) { console.error('Daily schedule rollover failed:', error.message); }
  }
  const unsubscribe = store.onTimeZoneChange?.(tick);
  tick();
  const check = setInterval(() => {
    try {
      const zone = store.timeZone();
      if (zone && (zone !== lastZone || dateInZone(Date.now(), zone) !== lastDay)) tick();
    } catch (error) { console.error('Daily schedule clock failed:', error.message); }
  }, 30_000);
  check.unref?.();
  return () => { clearTimeout(timer); clearInterval(check); unsubscribe?.(); };
}
