export const STATUSES = [
  { id: 'not-started', label: 'Not started' },
  { id: 'in-progress', label: 'In progress' },
  { id: 'blocked', label: 'Blocked' },
  { id: 'done', label: 'Done' },
  { id: 'wont-do', label: 'Won’t do' },
];
export const PERIODS = [
  { id: 'all-day', label: 'All day', icon: 'calendar' },
  { id: 'morning', label: 'Morning', icon: 'sunrise' },
  { id: 'afternoon', label: 'Afternoon', icon: 'sun' },
  { id: 'evening', label: 'Evening', icon: 'moon' },
];
export const LINK_TYPES = [
  { id: 'github', label: 'GitHub', placeholder: 'https://github.com/…' },
  { id: 'confluence', label: 'Confluence', placeholder: 'https://your-team.atlassian.net/wiki/…' },
  { id: 'codex', label: 'Codex', placeholder: 'https://… or codex://…' },
  { id: 'other', label: 'Other', placeholder: 'https://…' },
];

function validateLinks(links) {
  if (links === undefined) return {};
  if (!links || typeof links !== 'object' || Array.isArray(links)) throw new Error('Task links must be an object.');
  const result = {};
  for (const { id, label } of LINK_TYPES) {
    const value = links[id];
    if (value === undefined || value === '') continue;
    if (typeof value !== 'string' || value.length > 2048) throw new Error(`${label} link must be a URL of at most 2,048 characters.`);
    const url = value.trim();
    if (!url) continue;
    try {
      const parsed = new URL(url);
      if (!parsed.hostname || parsed.username || parsed.password || !(['https:', 'http:'].includes(parsed.protocol) || (id === 'codex' && parsed.protocol === 'codex:'))) throw new Error();
    } catch { throw new Error(`Enter a valid ${label} link (${id === 'codex' ? 'https://, http://, or codex://' : 'https:// or http://'}).`); }
    result[id] = url;
  }
  return result;
}

export function normalizeTags(tags = []) {
  if (!Array.isArray(tags)) throw new Error('Tags must be a list of text.');
  const seen = new Set();
  const result = [];
  for (const tag of tags) {
    if (typeof tag !== 'string' || tag.trim().length > 80) throw new Error('Each tag must be text of at most 80 characters.');
    const text = tag.trim();
    const key = text.toLowerCase();
    if (text && !seen.has(key)) { seen.add(key); result.push(text); }
  }
  if (result.length > 20) throw new Error('Use at most 20 tags per task.');
  return result;
}

export function groupTasksByTag(tasks) {
  const groups = new Map();
  const untagged = [];
  for (const task of tasks) {
    if (!task.tags?.length) { untagged.push(task); continue; }
    for (const tag of task.tags) {
      const key = `tag:${tag.toLowerCase()}`;
      if (!groups.has(key)) groups.set(key, { key, label: tag, tasks: [] });
      groups.get(key).tasks.push(task);
    }
  }
  const statusOrder = new Map(STATUSES.map((status, index) => [status.id, index]));
  const result = [...groups.values()].sort((a, b) => a.label.localeCompare(b.label));
  if (untagged.length || !tasks.length) result.push({ key: 'untagged', label: 'Untagged', tasks: untagged });
  for (const group of result) group.tasks.sort((a, b) => statusOrder.get(a.status) - statusOrder.get(b.status) || a.priority - b.priority);
  return result;
}

export const STORAGE_KEY = 'my-daily.tasks.v1';
export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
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
  const links = validateLinks(task.links);
  const tags = normalizeTags(task.tags);
  return { ...(tags.length ? { tags } : {}), ...(Object.keys(links).length ? { links } : {}), id: task.id, title: task.title.trim(), description: task.description, dueDate: task.dueDate, priority: task.priority, status: task.status, schedule: task.schedule ? { date: task.schedule.date, period: task.schedule.period } : null };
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

export function assignTaskGroup(tasks, id, status, tag) {
  const task = tasks.find(item => item.id === id);
  if (!task) return tasks;
  const tags = tag === undefined ? task.tags : tag === null ? [] : normalizeTags([...(task.tags || []), tag]);
  return putTask(tasks, { ...task, status, tags });
}

export function previousDay(day) {
  if (!validDate(day)) throw new Error('Choose a valid date.');
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}
