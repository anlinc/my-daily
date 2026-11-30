import { useEffect, useState } from 'react';
import { localDate } from '../model.js';

export function useToday() {
  const [today, setToday] = useState(localDate);
  useEffect(() => {
    let timer, current;
    function update() {
      const now = new Date(); current = localDate(now); setToday(current);
      clearTimeout(timer);
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(update, Math.max(1, midnight.getTime() - now.getTime()));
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
