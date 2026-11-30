export const STATUSES = [
  { id: 'not-started', label: 'Not started' },
  { id: 'in-progress', label: 'In progress' },
  { id: 'done', label: 'Done' },
  { id: 'wont-do', label: 'Won’t do' },
];
export const PERIODS = [
  { id: 'all-day', label: 'All day', icon: 'calendar' },
  { id: 'morning', label: 'Morning', icon: 'sunrise' },
  { id: 'afternoon', label: 'Afternoon', icon: 'sun' },
  { id: 'evening', label: 'Evening', icon: 'moon' },
];
export const STORAGE_KEY = 'my-daily.tasks.v1';
export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00`);
  return !Number.isNaN(date.getTime()) && localDate(date) === value;
}
export function validateTask(task) {
  if (!task || typeof task !== 'object') throw new Error('Invalid task.');
  if (typeof task.id !== 'string' || !task.id) throw new Error('Task ID is missing.');
  if (typeof task.title !== 'string' || !task.title.trim() || task.title.trim().length > 200) throw new Error('Please enter a title of 1–200 characters.');
  if (typeof task.description !== 'string' || task.description.length > 5000) throw new Error('Description must be at most 5,000 characters.');
  if (!STATUSES.some(s => s.id === task.status)) throw new Error('Choose a valid status.');
  if (!Number.isInteger(task.priority) || task.priority < 0 || task.priority > 3) throw new Error('Choose a priority from 0 to 3.');
  if (task.dueDate !== '' && !validDate(task.dueDate)) throw new Error('Choose a valid due date.');
  if (task.schedule !== null && (!task.schedule || !validDate(task.schedule.date) || !PERIODS.some(p => p.id === task.schedule.period))) throw new Error('Choose a valid schedule.');
  return { id: task.id, title: task.title.trim(), description: task.description, dueDate: task.dueDate, priority: task.priority, status: task.status, schedule: task.schedule ? { date: task.schedule.date, period: task.schedule.period } : null };
}
export function readTasks(raw) {
  if (raw === null) return [];
  const data = JSON.parse(raw);
  if (!Array.isArray(data)) throw new Error('Saved tasks are not a list.');
  const tasks = data.map(validateTask);
  if (new Set(tasks.map(t => t.id)).size !== tasks.length) throw new Error('Saved tasks contain duplicate IDs.');
  return tasks;
}
export function putTask(tasks, task) {
  const valid = validateTask(task);
  return tasks.some(t => t.id === valid.id) ? tasks.map(t => t.id === valid.id ? valid : t) : [...tasks, valid];
}
export function scheduleTask(tasks, id, period, date) {
  const task = tasks.find(t => t.id === id);
  if (!task) return tasks;
  return putTask(tasks, { ...task, schedule: period ? { date, period } : null });
}
export function deleteTask(tasks, id) {
  return tasks.filter(t => t.id !== id);
}
