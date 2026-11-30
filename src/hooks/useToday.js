import { useEffect, useState } from 'react';
import { localDate, nextMidnight, deviceTimeZone } from '../dates.js';

export function useToday() {
  const [today, setToday] = useState(localDate);
  useEffect(() => {
    let timer, current;
    function update() {
      const now = new Date(); current = localDate(now); setToday(current);
      clearTimeout(timer);
      timer = setTimeout(update, Math.max(1, nextMidnight(now.getTime(), deviceTimeZone()) - now.getTime()));
    }
    update();
    const check = setInterval(() => { if (localDate() !== current) update(); }, 30_000);
    const visible = () => { if (!document.hidden) update(); };
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', visible);
    return () => { clearTimeout(timer); clearInterval(check); window.removeEventListener('focus', update); document.removeEventListener('visibilitychange', visible); };
  }, []);
  return today;
}
