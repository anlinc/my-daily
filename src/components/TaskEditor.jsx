import { useLayoutEffect, useRef, useState } from 'react';
import { LINK_TYPES, PERIODS, STATUSES, normalizeTags, validateTask } from '../model.js';
import { DatePicker } from './DatePicker.jsx';
import { MarkdownEditor } from './MarkdownEditor.jsx';
import { useAutosave } from '../hooks/useAutosave.js';

export function TaskEditor({ task, today, onSave, onDelete, onClose, availableTags = [] }) {
  const dialogRef = useRef(null);
  const titleRef = useRef(null);
  const outsidePress = useRef(false);
  function isBackdrop(event) {
    if (event.target !== event.currentTarget) return false;
    const bounds = event.currentTarget.getBoundingClientRect();
    return event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom;
  }
  const [draft, setDraft] = useState(() => ({
    title: task?.title || '', description: task?.description || '', dueDate: task?.dueDate || '',
    tags: task?.tags || [],
    priority: task?.priority ?? 2, status: task?.status || 'not-started',
    links: Object.fromEntries(LINK_TYPES.map(({ id }) => [id, task?.links?.[id] || ''])),
    periodTouched: false,
    period: task?.schedule?.date === today ? task.schedule.period : '',
  }));
  const [tagInput, setTagInput] = useState('');
  function addTag() {
    try { update('tags', normalizeTags([...draft.tags, tagInput])); setTagInput(''); setError(''); }
    catch (failure) { setError(failure.message); }
  }
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const newId = useRef(crypto.randomUUID());
  const value = {
    id: task?.id || newId.current, title: draft.title, description: draft.description,
    tags: tagInput.trim() ? [...draft.tags, tagInput] : draft.tags, links: draft.links,
    dueDate: draft.dueDate, priority: Number(draft.priority), status: draft.status,
    schedule: draft.periodTouched ? (draft.period ? { date: today, period: draft.period } : null) : (task?.schedule || null),
  };
  const autosave = useAutosave({ value, task, onSave });
  async function closeEditor() {
    if (pending.current) return;
    if (!task) { onClose(); return; }
    pending.current = true; setSaving(true);
    try { if (await autosave.flush()) onClose(task.id); }
    finally { pending.current = false; setSaving(false); }
  }
  async function discard() {
    if (pending.current) return;
    pending.current = true; setSaving(true);
    await autosave.stop(); onClose(task.id);
  }
  const update = (key, value) => { setDraft(previous => ({ ...previous, [key]: value, ...(key === 'period' ? { periodTouched: true } : {}) })); setError(''); };
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    titleRef.current.focus();
    return () => dialog.close();
  }, []);
  async function submit(event) {
    event.preventDefault();
    if (task) { await autosave.flush(); return; }
    if (pending.current) return;
    pending.current = true; setSaving(true);
    try {
      const next = validateTask(value);
      if (await onSave(next)) onClose(next.id);
      else setError('Your task could not be saved. Check the connection to the local server, then try again.');
    } catch (failure) { setError(failure.message); }
    finally { pending.current = false; setSaving(false); }
  }
  async function remove() {
    if (pending.current) return;
    pending.current = true; setSaving(true);
    try {
      await autosave.stop();
      if (await onDelete(task.id)) onClose();
      else setError('Your task could not be deleted. Check the connection to the local server and try again.');
    } finally { autosave.resume(); pending.current = false; setSaving(false); }
  }
  return <dialog ref={dialogRef} id="task-dialog" aria-labelledby="dialog-title"
    onPointerDown={event => { outsidePress.current = event.button === 0 && isBackdrop(event); }}
    onPointerCancel={() => { outsidePress.current = false; }}
    onClick={event => {
      const startedOutside = outsidePress.current;
      outsidePress.current = false;
      if (startedOutside && isBackdrop(event)) void closeEditor();
    }}
    onCancel={event => { event.preventDefault(); void closeEditor(); }}>
    <form id="task-form" onSubmit={submit}>
      <fieldset className="editor-fields" disabled={saving}>
      <header className="dialog-heading"><h2 id="dialog-title">{task ? 'Edit task' : 'New task'}</h2><button type="button" className="icon-button" id="close-dialog" aria-label="Close task editor" onClick={closeEditor}>×</button></header>
      <label>Title <span className="required">*</span><input ref={titleRef} name="title" required maxLength={200} placeholder="Task title" autoComplete="off" value={draft.title} onChange={event => update('title', event.target.value)} /></label>
      <div className="tag-editor">
        <label htmlFor="task-tag-input">Tags</label>
        {draft.tags.length > 0 && <ul className="tag-editor-list" aria-label="Task tags">{draft.tags.map(tag => <li key={tag.toLowerCase()} className="tag-chip"><span>{tag}</span><button type="button" aria-label={`Remove tag ${tag}`} onClick={() => update('tags', draft.tags.filter(value => value !== tag))}>×</button></li>)}</ul>}
        <div className="tag-input-row"><input id="task-tag-input" name="tag" list="existing-tags" maxLength={80} placeholder="Add a tag" autoComplete="off" value={tagInput} onChange={event => { setTagInput(event.target.value); setError(''); }} onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); addTag(); } }} aria-describedby="tag-hint" /><button className="button secondary" type="button" disabled={!tagInput.trim()} onClick={addTag}>Add tag</button></div>
        <datalist id="existing-tags">{availableTags.map(tag => <option key={tag} value={tag} />)}</datalist>
        <p id="tag-hint" className="field-hint">Press Enter or Add tag. You can add more than one.</p>
      </div>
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
      <p id="form-error" role="alert" className="form-error" hidden={!(error || autosave.error)}>{error || autosave.error}</p>
      <footer className="dialog-actions">
        {task && <button type="button" className="button danger" id="delete-task" onClick={remove}>Delete task</button>}
        {task && <span className="autosave-status" role="status" aria-live="polite">{autosave.status === 'saved' ? 'Saved' : autosave.status === 'saving' ? 'Saving…' : autosave.status === 'error' ? 'Not saved' : 'Unsaved changes'}</span>}
        {!task && <span />}
        {task && autosave.error && <><button type="button" className="button secondary" onClick={() => autosave.flush()}>Retry</button><button type="button" className="button secondary" onClick={discard}>Discard unsaved changes</button></>}
        <button type="button" className={`button ${task ? 'primary' : 'secondary'}`} id="cancel-dialog" onClick={closeEditor}>{task ? 'Close' : 'Cancel'}</button>
        {!task && <button type="submit" className="button primary" id="save-task">Create task</button>}
      </footer>
      </fieldset>
    </form>
  </dialog>;
}
