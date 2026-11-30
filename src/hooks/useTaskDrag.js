import { useRef, useState } from 'react';

export function useTaskDrag({ readOnly, onSchedule, onStatus, onGroup }) {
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
  function zone({ period, status, tag }) {
    const key = period ? `period:${period}` : tag !== undefined ? JSON.stringify(['tag', status, tag]) : `status:${status}`;
    const allowed = () => !readOnly && current.current && (!current.current.fromDay || Boolean(period));
    return {
      active: activeZone === key,
      onDragOver(event) {
        if (!allowed()) return;
        event.preventDefault();
        event.stopPropagation();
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
        else if (tag !== undefined) onGroup(id, status, tag);
        else onStatus(id, status);
        end();
      },
    };
  }
  return { dragging, start, end, zone };
}
