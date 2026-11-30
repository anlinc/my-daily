import { useLayoutEffect, useRef, useState } from 'react';
import { LINK_TYPES, PERIODS, STATUSES, validateTask } from '../model.js';
import { DatePicker } from './DatePicker.jsx';
import { MarkdownEditor } from './MarkdownEditor.jsx';

export function TaskEditor({ task, today, onSave, onDelete, onClose }) {
  const dialogRef = useRef(null);
  const titleRef = useRef(null);
  const [draft, setDraft] = useState(() => ({
    title: task?.title || '', description: task?.description || '', dueDate: task?.dueDate || '',
    priority: task?.priority ?? 2, status: task?.status || 'not-started',
    links: Object.fromEntries(LINK_TYPES.map(({ id }) => [id, task?.links?.[id] || ''])),
    period: task?.schedule?.date === today ? task.schedule.period : '',
  }));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const update = (key, value) => setDraft(previous => ({ ...previous, [key]: value }));
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    titleRef.current.focus();
    return () => dialog.close();
  }, []);
  async function submit(event) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true; setSaving(true);
    try {
      const next = validateTask({
        id: task?.id || crypto.randomUUID(), title: draft.title, description: draft.description,
        links: draft.links, dueDate: draft.dueDate, priority: Number(draft.priority), status: draft.status,
        schedule: draft.period ? { date: today, period: draft.period } : null,
      });
      if (await onSave(next)) onClose(next.id);
      else setError('Your task could not be saved. Check the connection to the local server, then try again.');
    } catch (failure) { setError(failure.message); }
    finally { pending.current = false; setSaving(false); }
  }
  async function remove() {
    if (pending.current) return;
    pending.current = true; setSaving(true);
    try {
      if (await onDelete(task.id)) onClose();
      else setError('Your task could not be deleted. Check the connection to the local server and try again.');
    } finally { pending.current = false; setSaving(false); }
  }
  return <dialog ref={dialogRef} id="task-dialog" aria-labelledby="dialog-title" onCancel={event => { event.preventDefault(); onClose(task?.id); }}>
    <form id="task-form" onSubmit={submit}>
      <header className="dialog-heading"><h2 id="dialog-title">{task ? 'Edit task' : 'New task'}</h2><button type="button" className="icon-button" id="close-dialog" aria-label="Close task editor" onClick={() => onClose(task?.id)}>×</button></header>
      <label>Title <span className="required">*</span><input ref={titleRef} name="title" required maxLength={200} placeholder="Task title" autoComplete="off" value={draft.title} onChange={event => update('title', event.target.value)} /></label>
      <MarkdownEditor value={draft.description} onChange={value => update('description', value)} />
      <div className="form-row"><DatePicker value={draft.dueDate} onChange={value => update('dueDate', value)} />
        <label>Priority<select name="priority" value={draft.priority} onChange={event => update('priority', Number(event.target.value))}>
          <option value="0">P0 · Urgent</option><option value="1">P1 · High</option><option value="2">P2 · Normal</option><option value="3">P3 · Low</option>
        </select></label>
      </div>
      <div className="form-row">
        <label>Status<select name="status" value={draft.status} onChange={event => update('status', event.target.value)}>{STATUSES.map(status => <option key={status.id} value={status.id}>{status.label}</option>)}</select></label>
        <label>Schedule for today<select name="period" value={draft.period} onChange={event => update('period', event.target.value)}><option value="">Not scheduled</option>{PERIODS.map(period => <option key={period.id} value={period.id}>{period.label}</option>)}</select></label>
      </div>
      <fieldset className="task-link-fields">
        <legend>Links</legend>
        {LINK_TYPES.map(({ id, label, placeholder }) => <label key={id}>{label} link<input type="url" name={`${id}Link`} placeholder={placeholder} maxLength={2048} autoComplete="off" value={draft.links[id]} onChange={event => update('links', { ...draft.links, [id]: event.target.value })} /></label>)}
      </fieldset>
      <p id="form-error" role="alert" className="form-error" hidden={!error}>{error}</p>
      <footer className="dialog-actions">{task && <button type="button" className="button danger" id="delete-task" disabled={saving} onClick={remove}>Delete task</button>}<span /><button type="button" className="button secondary" id="cancel-dialog" onClick={() => onClose(task?.id)}>Cancel</button><button type="submit" className="button primary" id="save-task" disabled={saving}>{task ? 'Save changes' : 'Create task'}</button></footer>
    </form>
  </dialog>;
}
