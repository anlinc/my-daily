import { STATUSES, PERIODS, STORAGE_KEY, localDate, readTasks, putTask, scheduleTask, deleteTask } from './model.js';

const $ = (selector) => document.querySelector(selector);
const icons = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  sunrise: '<path d="M3 18h18M5 14a7 7 0 0 1 14 0M12 2v3M3 6l2 2m14-2-2 2M2 13h2m16 0h2M5 22h14"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M3 6h.01M3 12h.01M3 18h.01"/>',
  drag: '<circle cx="9" cy="5" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="19" r="1"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
const escape = (value) => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let tasks = [];
let storageBroken = false;
let today = localDate();
let editingId = null;
let draggedId = null;
let draggedFromDay = false;
const collapsedGroups = new Set(['done', 'wont-do']);
const dialog = $('#task-dialog');
const form = $('#task-form');
function warn(message) {
  $('#storage-warning').textContent = message;
  $('#storage-warning').hidden = false;
}
try { tasks = readTasks(localStorage.getItem(STORAGE_KEY)); }
catch {
  storageBroken = true;
  warn('Saved tasks could not be loaded. To protect them, changes are disabled. Check browser storage access or back up and repair the my-daily.tasks.v1 entry before reloading.');
}
function commit(next, message) {
  if (storageBroken) return false;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); }
  catch {
    warn('Your change could not be saved. Your previous tasks are unchanged. Check available browser storage and try again.');
    return false;
  }
  tasks = next;
  $('#storage-warning').hidden = true;
  render();
  $('#announcement').textContent = message;
  return true;
}
function dueLabel(task) {
  if (!task.dueDate) return '';
  const date = new Date(`${task.dueDate}T12:00:00`);
  const label = task.dueDate === today ? 'Today' : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
  const overdue = task.dueDate < today && !['done', 'wont-do'].includes(task.status);
  return `<span class="due-date ${overdue ? 'overdue' : ''}">${overdue ? 'Overdue · ' : ''}${escape(label)}</span>`;
}
function card(task, scheduled = false) {
  const period = task.schedule?.date === today ? task.schedule.period : '';
  return `<article class="task-card ${task.status === 'done' ? 'completed' : ''}" draggable="true" data-task-id="${escape(task.id)}">
    <div class="card-top"><span class="drag-handle" title="Drag to schedule">${icon('drag')}</span><button class="task-title" data-edit="${escape(task.id)}">${escape(task.title)}</button>${scheduled ? `<button class="icon-button unschedule" data-unschedule="${escape(task.id)}" aria-label="Remove ${escape(task.title)} from My Day" title="Remove from My Day">×</button>` : ''}</div>
    <div class="card-bottom"><span class="priority p${task.priority}">P${task.priority}</span>${dueLabel(task)}<label class="schedule-control"><span class="sr-only">Schedule ${escape(task.title)} for today</span><select data-schedule="${escape(task.id)}" ${storageBroken ? 'disabled' : ''}><option value="">＋ Schedule</option>${PERIODS.map(p => `<option value="${p.id}" ${p.id === period ? 'selected' : ''}>${p.label}</option>`).join('')}</select></label></div>
  </article>`;
}
function render() {
  $('#today-label').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase();
  const planned = tasks.filter(t => t.schedule?.date === today);
  const done = planned.filter(t => t.status === 'done').length;
  $('#day-count').textContent = `${planned.length} planned`;
  $('#task-count').textContent = `${tasks.length} task${tasks.length === 1 ? '' : 's'}`;
  $('#progress-label').textContent = 'Completed';
  $('#progress-count').textContent = `${done} / ${planned.length}`;
  $('#day-progress').max = planned.length || 1;
  $('#day-progress').value = done;
  $('#schedule').innerHTML = PERIODS.map((p, index) => {
    const items = planned.filter(t => t.schedule.period === p.id);
    return `${index ? `<div class="break"><span></span>${index === 1 ? 'Lunch' : 'Dinner'}<span></span></div>` : ''}<section class="day-slot ${p.id}" data-period="${p.id}" aria-label="${p.label} schedule"><header class="slot-heading"><span class="slot-icon">${icon(p.icon)}</span><div><h3>${p.label}</h3></div><span class="slot-count">${items.length ? `${items.length} task${items.length === 1 ? '' : 's'}` : ''}</span></header><div class="slot-tasks">${items.length ? items.map(t => card(t, true)).join('') : `<div class="drop-placeholder"><span aria-hidden="true">＋</span><p>Drop tasks here</p></div>`}</div></section>`;
  }).join('');
  $('#task-groups').innerHTML = STATUSES.map(s => {
    const items = tasks.filter(t => t.status === s.id).sort((a, b) => a.priority - b.priority);
    const collapsed = collapsedGroups.has(s.id);
    return `<section class="status-group ${s.id}${collapsed ? ' is-collapsed' : ''}" data-status="${s.id}" aria-label="${s.label} tasks"><header class="group-heading"><h3><button class="group-toggle" type="button" data-toggle-status="${s.id}" aria-expanded="${!collapsed}" aria-controls="group-${s.id}"><span class="status-dot"></span><span>${s.label}</span><span class="group-count">${items.length}</span><svg class="group-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></button></h3></header><div class="group-tasks" id="group-${s.id}" tabindex="0" role="region" aria-label="${s.label} task list" ${collapsed ? 'hidden' : ''}>${items.length ? items.map(t => card(t)).join('') : `<p class="empty-group">No tasks</p>`}</div></section>`;
  }).join('');
  $('#new-task').disabled = storageBroken;
  $('#add-task').disabled = storageBroken;
  $('#clear-all').disabled = storageBroken || tasks.length === 0;
}
function openEditor(id = null) {
  if (storageBroken) return;
  editingId = id;
  form.reset();
  const task = tasks.find(t => t.id === id);
  if (task) {
    for (const key of ['title', 'description', 'dueDate', 'priority', 'status']) form.elements[key].value = task[key];
    form.elements.period.value = task.schedule?.date === today ? task.schedule.period : '';
  }
  $('#dialog-title').textContent = task ? 'Edit task' : 'New task';
  $('#save-task').textContent = task ? 'Save changes' : 'Create task';
  $('#delete-task').hidden = !task;
  $('#form-error').hidden = true;
  dialog.showModal();
  form.elements.title.focus();
}
function closeEditor() {
  dialog.close();
  const target = editingId && [...document.querySelectorAll('[data-edit]')].find(el => el.dataset.edit === editingId);
  (target || $('#new-task')).focus();
}
$('#new-task').addEventListener('click', () => openEditor());
$('#add-task').addEventListener('click', () => openEditor());
$('#clear-all').addEventListener('click', () => {
  if (storageBroken || tasks.length === 0) return;
  const confirmed = window.confirm(`Delete all ${tasks.length} task${tasks.length === 1 ? '' : 's'}? This will also clear My Day. This cannot be undone.`);
  if (confirmed && commit([], 'All tasks cleared.')) {
    $('#new-task').focus();
  }
});
$('#close-dialog').addEventListener('click', closeEditor);
$('#cancel-dialog').addEventListener('click', closeEditor);
dialog.addEventListener('cancel', event => { event.preventDefault(); closeEditor(); });
form.addEventListener('submit', event => {
  event.preventDefault();
  try {
    const values = new FormData(form);
    const period = values.get('period');
    const task = { id: editingId || crypto.randomUUID(), title: values.get('title'), description: values.get('description'), dueDate: values.get('dueDate'), priority: Number(values.get('priority')), status: values.get('status'), schedule: period ? { date: today, period } : null };
    if (commit(putTask(tasks, task), editingId ? 'Task updated.' : 'Task created.')) closeEditor();
    else throw new Error('Your task could not be saved. Check browser storage access and available space, then try again.');
  } catch (error) {
    $('#form-error').textContent = error.message;
    $('#form-error').hidden = false;
  }
});
$('#delete-task').addEventListener('click', () => {
  if (commit(deleteTask(tasks, editingId), 'Task deleted.')) closeEditor();
  else {
    $('#form-error').textContent = 'Your task could not be deleted. Check browser storage access and try again.';
    $('#form-error').hidden = false;
  }
});
document.addEventListener('click', event => {
  const toggle = event.target.closest('[data-toggle-status]');
  if (toggle) {
    const status = toggle.dataset.toggleStatus;
    if (collapsedGroups.has(status)) collapsedGroups.delete(status);
    else collapsedGroups.add(status);
    const collapsed = collapsedGroups.has(status);
    toggle.setAttribute('aria-expanded', String(!collapsed));
    $(`#group-${status}`).hidden = collapsed;
    toggle.closest('.status-group').classList.toggle('is-collapsed', collapsed);
    return;
  }
  const edit = event.target.closest('[data-edit]');
  if (edit) openEditor(edit.dataset.edit);
  const remove = event.target.closest('[data-unschedule]');
  if (remove && commit(scheduleTask(tasks, remove.dataset.unschedule, '', today), 'Task removed from My Day.')) {
    [...document.querySelectorAll('[data-edit]')].find(el => el.dataset.edit === remove.dataset.unschedule)?.focus();
  }
});
document.addEventListener('change', event => {
  const select = event.target.closest('[data-schedule]');
  if (!select) return;
  const id = select.dataset.schedule;
  const previous = tasks.find(t => t.id === id)?.schedule;
  if (commit(scheduleTask(tasks, id, select.value, today), 'Schedule updated.')) {
    [...document.querySelectorAll('[data-schedule]')].find(el => el.dataset.schedule === id)?.focus();
  } else { select.value = previous?.date === today ? previous.period : ''; }
});
document.addEventListener('dragstart', event => {
  const card = event.target.closest('[data-task-id]');
  if (!card || storageBroken || event.target.closest('select')) { event.preventDefault(); return; }
  draggedId = card.dataset.taskId;
  draggedFromDay = Boolean(card.closest('.day-pane'));
  document.body.classList.toggle('is-unscheduling', draggedFromDay);
  event.dataTransfer.setData('text/plain', draggedId);
  event.dataTransfer.effectAllowed = 'move';
  card.classList.add('dragging');
  document.body.classList.add('is-dragging');
});
function clearDrag() {
  draggedId = null;
  draggedFromDay = false;
  document.body.classList.remove('is-dragging', 'is-unscheduling');
  document.querySelectorAll('.drag-over, .dragging').forEach(el => el.classList.remove('drag-over', 'dragging'));
}
document.addEventListener('dragend', clearDrag);
function dropZone(target) {
  // A card dragged from My Day returns to Tasks without changing its status.
  const tasksPane = target.closest('.tasks-pane');
  if (draggedFromDay && tasksPane) return tasksPane;
  return target.closest('[data-period], [data-status]');
}
document.addEventListener('dragover', event => {
  const zone = dropZone(event.target);
  if (!zone || !draggedId) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  document.querySelectorAll('.drag-over').forEach(el => { if (el !== zone) el.classList.remove('drag-over'); });
  zone.classList.add('drag-over');
});
document.addEventListener('dragleave', event => {
  const zone = dropZone(event.target);
  if (zone && !zone.contains(event.relatedTarget)) zone.classList.remove('drag-over');
});
document.addEventListener('drop', event => {
  const zone = dropZone(event.target);
  if (!zone || !draggedId) return;
  event.preventDefault();
  const task = tasks.find(t => t.id === draggedId);
  if (task) {
    if (zone.dataset.period) commit(scheduleTask(tasks, task.id, zone.dataset.period, today), 'Task scheduled.');
    else if (draggedFromDay) commit(scheduleTask(tasks, task.id, '', today), 'Task removed from My Day.');
    else commit(putTask(tasks, { ...task, status: zone.dataset.status }), 'Task status updated.');
  }
  clearDrag();
});
window.addEventListener('storage', event => {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  try {
    tasks = readTasks(localStorage.getItem(STORAGE_KEY));
    storageBroken = false;
    $('#storage-warning').hidden = true;
    if (dialog.open) closeEditor();
    render();
    $('#announcement').textContent = 'Tasks updated from another tab.';
  } catch {
    storageBroken = true;
    warn('Saved tasks in another tab could not be loaded. Changes are disabled to protect your data. Reload after repairing browser storage.');
    if (dialog.open) closeEditor();
    render();
  }
});
setInterval(() => {
  const date = localDate();
  if (date !== today) { today = date; render(); }
}, 30_000);
render();
