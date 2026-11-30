import { useRef, useState } from 'react';

export function useTaskDrag({ readOnly, onSchedule, onStatus }) {
  const current = useRef(null);
  const [dragging, setDragging] = useState(null);
  const [activeZone, setActiveZone] = useState(null);
  function end() { current.current = null; setDragging(null); setActiveZone(null); }
  function start(event, task, fromDay) {
    if (readOnly || event.target.closest('select, a')) { event.preventDefault(); return; }
    const drag = { id: task.id, fromDay };
    current.current = drag;
    setDragging(drag);
    event.dataTransfer.setData('text/plain', task.id);
    event.dataTransfer.effectAllowed = 'move';
  }
  function zone({ period, status }) {
    const key = period ? `period:${period}` : `status:${status}`;
    const allowed = () => !readOnly && current.current && (!current.current.fromDay || Boolean(period));
    return {
      active: activeZone === key,
      onDragOver(event) {
        if (!allowed()) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        setActiveZone(key);
      },
      onDragLeave(event) {
        if (!event.relatedTarget || !event.currentTarget.contains(event.relatedTarget)) setActiveZone(null);
      },
      onDrop(event) {
        if (!allowed()) return;
        event.preventDefault();
        event.stopPropagation();
        const { id } = current.current;
        if (period) onSchedule(id, period);
        else onStatus(id, status);
        end();
      },
    };
  }
  return { dragging, start, end, zone };
}
