import { LINK_TYPES, STATUSES } from '../model.js';
import { Icon } from './Icon.jsx';

function DueDate({ task, today }) {
  if (!task.dueDate) return null;
  const date = new Date(`${task.dueDate}T12:00:00`);
  const label = task.dueDate === today ? 'Today' : date.toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', ...(date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}),
  });
  const overdue = task.dueDate < today && !['done', 'wont-do'].includes(task.status);
  return <span className={`due-date${overdue ? ' overdue' : ''}`}>{overdue ? 'Overdue · ' : ''}{label}</span>;
}

export function TaskCard({ task, scheduled = false, today, readOnly, drag, onEdit, onUnschedule, onStatus }) {
  const dragging = drag.dragging?.id === task.id;
  return <article className={`task-card${task.status === 'done' ? ' completed' : ''}${dragging ? ' dragging' : ''}`} draggable={!readOnly} data-task-id={task.id}
    onDragStart={event => drag.start(event, task, scheduled)} onDragEnd={drag.end}>
    <div className="card-top">
      <span className="drag-handle" title="Drag to schedule"><Icon name="drag" /></span>
      <button className="task-title" data-edit={task.id} onClick={() => onEdit(task)}>{task.title}</button>
      {scheduled && <button className="icon-button unschedule" data-unschedule={task.id} aria-label={`Remove ${task.title} from My Day`} title="Remove from My Day" disabled={readOnly} onClick={() => onUnschedule(task.id)}>×</button>}
    </div>
    <div className="card-bottom">
      {LINK_TYPES.some(({ id }) => task.links?.[id]) && <span className="task-links">
        {LINK_TYPES.filter(({ id }) => task.links?.[id]).map(({ id, label }) => <a key={id} className="task-link" href={task.links[id]} target="_blank" rel="noopener noreferrer" draggable={false} aria-label={`Open ${label} link for ${task.title}`} title={`Open ${label}`}><Icon name={id} /></a>)}
      </span>}
      <span className={`priority p${task.priority}`}>P{task.priority}</span><DueDate task={task} today={today} />
      {scheduled && <label className="task-control"><span className="sr-only">Status for {task.title}</span>
        <select aria-label={`Status for ${task.title}`} data-task-status={task.id} value={task.status} disabled={readOnly} onChange={event => onStatus(task.id, event.target.value)}>
          {STATUSES.map(status => <option key={status.id} value={status.id}>{status.label}</option>)}
        </select>
      </label>}
    </div>
  </article>;
}
