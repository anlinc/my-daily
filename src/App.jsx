import { useRef, useState } from 'react';
import { deleteTask, putTask, scheduleTask, groupTasksByTag, assignTaskGroup } from './model.js';
import { useTasks } from './hooks/useTasks.js';
import { useToday } from './hooks/useToday.js';
import { useTaskDrag } from './hooks/useTaskDrag.js';
import { Icon } from './components/Icon.jsx';
import { MyDay } from './components/MyDay.jsx';
import { TasksPane } from './components/TasksPane.jsx';
import { TaskEditor } from './components/TaskEditor.jsx';

export default function App() {
  const today = useToday();
  const { tasks, readOnly, warning, commit, announcement, importYesterday, dayMessage } = useTasks(today);
  const [collapsed, setCollapsed] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState(() => new Set());
  const [editor, setEditor] = useState(null);
  const rootRef = useRef(null);
  const newTaskRef = useRef(null);
  const toggleRef = useRef(null);

  function focusTask(id, fallback = newTaskRef) {
    requestAnimationFrame(() => {
      if (!rootRef.current) return;
      const title = [...rootRef.current.querySelectorAll('[data-edit]')].find(element => element.dataset.edit === id && element.getClientRects().length);
      (title || fallback.current)?.focus();
    });
  }
  function closeEditor(id) { setEditor(null); focusTask(id); }
  function updateStatus(id, status) {
    return commit(current => {
      const task = current.find(item => item.id === id);
      return task ? putTask(current, { ...task, status }) : current;
    }, 'Task status updated.');
  }
  async function unschedule(id) {
    if (await commit(current => scheduleTask(current, id, '', today), 'Task removed from My Day.')) focusTask(id, toggleRef);
  }
  const drag = useTaskDrag({
    readOnly,
    onSchedule: (id, period) => commit(current => scheduleTask(current, id, period, today), 'Task scheduled.'),
    onStatus: updateStatus,
    onGroup: (id, status, tag) => commit(current => assignTaskGroup(current, id, status, tag), tag === null ? 'Task tags cleared and status updated.' : 'Task tagged and status updated.'),
  });
  const cardProps = { today, readOnly, drag, onEdit: task => { if (!readOnly) setEditor({ task }); }, onStatus: updateStatus, onUnschedule: unschedule };
  const planned = tasks.filter(task => task.schedule?.date === today);
  const backlog = tasks.filter(task => task.schedule?.date !== today);
  async function clearAll() {
    if (readOnly || !tasks.length) return;
    if (window.confirm(`Delete all ${tasks.length} task${tasks.length === 1 ? '' : 's'}? This will also clear My Day. This cannot be undone.`) && await commit(() => [], 'All tasks cleared.')) newTaskRef.current.focus();
  }
  function toggleGroup(key) {
    setCollapsedGroups(previous => { const next = new Set(previous); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  }

  return <>
    <div ref={rootRef} className={`shell${drag.dragging ? ' is-dragging' : ''}`}>
      <header className="topbar">
        <a className="brand" href="/" aria-label="MY DAILY home"><h1 aria-label="MY DAILY">{['MY', 'DAILY'].map(word => <span key={word} className="brand-word" aria-hidden="true">{[...word].map((letter, index) => <span key={index}>{letter}</span>)}</span>)}</h1></a>
        <div className="header-actions"><p className="date-label" id="today-label">{new Date(`${today}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()}</p><button ref={newTaskRef} className="button primary" id="new-task" disabled={readOnly} onClick={() => setEditor({ task: null })}><Icon name="plus" /> New task</button></div>
      </header>
      <main>
        <div id="storage-warning" className="warning" role="alert" hidden={!warning}>{warning}</div>
        <div className={`workspace${collapsed ? ' tasks-collapsed' : ''}`} id="workspace">
          <MyDay tasks={planned} cardProps={cardProps} onImportYesterday={importYesterday} importMessage={dayMessage} />
          <TasksPane tasks={backlog} allTaskCount={tasks.length} cardProps={cardProps} collapsed={collapsed} onToggle={() => setCollapsed(value => !value)} collapsedGroups={collapsedGroups} onToggleGroup={toggleGroup} onClear={clearAll} toggleRef={toggleRef} />
        </div>
      </main>
    </div>
    {editor && <TaskEditor key={editor.task?.id || 'new'} task={editor.task} today={today} availableTags={groupTasksByTag(tasks).filter(group => group.key !== 'untagged').map(group => group.label)} onSave={(task, expected) => commit(current => {
      if (editor.task) {
        const existing = current.find(item => item.id === task.id);
        if (!existing || JSON.stringify(existing) !== JSON.stringify(expected)) throw new Error('This task was changed or deleted in another tab. Your draft is kept here; close and reopen the task to use its latest version.');
      }
      return putTask(current, task);
    }, editor.task ? 'Task updated.' : 'Task created.')} onDelete={id => commit(current => deleteTask(current, id), 'Task deleted.')} onClose={closeEditor} />}
    <div id="announcement" className="sr-only" aria-live="polite" role="status">{announcement}</div>
  </>;
}
