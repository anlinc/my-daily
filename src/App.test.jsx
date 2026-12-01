import { StrictMode } from 'react';
import { act, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import App from './App.jsx';
import { localDate, STORAGE_KEY } from './model.js';

const task = (overrides = {}) => ({ id: 'one', title: 'Plan the release', description: '**Important** notes', dueDate: '', priority: 2, status: 'not-started', schedule: null, ...overrides });
const scheduled = (overrides = {}) => task({ schedule: { date: localDate(), period: 'all-day' }, ...overrides });
let database;
let revision;
let failWrites;
const saved = () => database;
async function setup(tasks = []) {
  database = tasks; revision = 0; failWrites = false;
  vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
    if (options.method === 'PUT') {
      if (failWrites) throw new Error('Disk full');
      const body = JSON.parse(options.body);
      if (body.revision !== revision) return { ok: false, status: 409, json: async () => ({ tasks: database, revision, error: 'Tasks changed in another tab.' }) };
      database = body.tasks; revision++;
    }
    return { ok: true, json: async () => ({ tasks: database, revision }) };
  }));
  const result = render(<StrictMode><App /></StrictMode>);
  await waitFor(() => expect(screen.getByRole('button', { name: 'New task', exact: true })).toBeEnabled());
  return { ...result, user: userEvent.setup() };
}
function dragCard(source, target) {
  const dataTransfer = { setData: vi.fn(), dropEffect: 'none', effectAllowed: 'none' };
  fireEvent.dragStart(source.querySelector('.drag-handle'), { dataTransfer });
  const over = createEvent.dragOver(target, { dataTransfer, cancelable: true });
  fireEvent(target, over);
  fireEvent.drop(target, { dataTransfer });
  fireEvent.dragEnd(source, { dataTransfer });
  return over.defaultPrevented;
}
async function addLink(user, type, url, label = '') {
  await user.click(screen.getByRole('button', { name: '+link', exact: true }));
  await user.selectOptions(screen.getByLabelText('Link category'), type);
  if (label) await user.type(screen.getByLabelText('Link label'), label);
  await user.type(screen.getByLabelText('Link URL'), url);
  await user.click(screen.getByRole('button', { name: 'Add link', exact: true }));
}

function broadcast(raw) {
  database = JSON.parse(raw); revision++;
  fireEvent(window, new Event('focus'));
}

describe('React task management', () => {
  test('loads existing tasks without changing their format', async () => {
    const items = [task(), scheduled({ id: 'two', title: 'Focus task' })];
    const { container } = await setup(items);
    expect(container.querySelectorAll('.tasks-pane .task-card')).toHaveLength(1);
    expect(container.querySelectorAll('.day-pane .task-card')).toHaveLength(1);
    expect(screen.getByText('1 planned')).toBeInTheDocument();
    expect(saved()).toEqual(items);
  });
  test.each(['all-day', 'morning', 'afternoon', 'evening'])('sorts the %s schedule by priority and reorders after edits', async period => {
    const items = [3, 1, 2, 0, 1].map((priority, index) => scheduled({
      id: `task-${index}`, title: `Scheduled task ${index}`, priority,
      status: ['not-started', 'in-progress', 'blocked', 'done', 'not-started'][index],
      schedule: { date: localDate(), period },
    }));
    const { user, container } = await setup(items);
    const order = () => [...container.querySelectorAll(`[data-period="${period}"] .task-card`)].map(card => card.dataset.taskId);
    expect(order()).toEqual(['task-3', 'task-1', 'task-4', 'task-2', 'task-0']);
    // Display sorting must not rewrite storage or move equal-priority tasks around.
    expect(saved()).toEqual(items);
    await user.click(screen.getByRole('button', { name: 'Scheduled task 0', exact: true }));
    await user.selectOptions(screen.getByLabelText('Priority'), '0');
    await user.click(screen.getByRole('button', { name: 'Close', exact: true }));
    expect(order()).toEqual(['task-0', 'task-3', 'task-1', 'task-4', 'task-2']);
  });
  test('Import yesterday updates My Day and reports how many unfinished tasks were loaded', async () => {
    const { user, container } = await setup([task()]);
    const previousFetch = fetch.getMockImplementation();
    fetch.mockImplementation(async (url, options) => {
      if (url !== '/api/day/import') return previousFetch(url, options);
      expect(JSON.parse(options.body).date).toBe(localDate());
      const imported = database[0].schedule ? 0 : 1;
      if (imported) { database = [scheduled()]; revision++; }
      return { ok: true, json: async () => ({ tasks: database, revision, imported }) };
    });
    await user.click(screen.getByRole('button', { name: 'Import yesterday' }));
    expect(container.querySelectorAll('.day-pane .task-card')).toHaveLength(1);
    expect(container.querySelector('.day-import-message')).toHaveTextContent('1 unfinished task imported');
    await user.click(screen.getByRole('button', { name: 'Import yesterday' }));
    expect(container.querySelectorAll('.day-pane .task-card')).toHaveLength(1);
    expect(container.querySelector('.day-import-message')).toHaveTextContent('No unfinished tasks');
  });
  test('creates and edits a task through the real React form', async () => {
    const { user } = await setup();
    await user.click(screen.getByRole('button', { name: 'New task', exact: true }));
    await user.type(screen.getByRole('textbox', { name: /Title/ }), 'Book a haircut');
    await user.type(screen.getByLabelText('Description', { exact: true }), 'Call **the salon**');
    await user.selectOptions(screen.getByLabelText('Priority'), '0');
    await user.click(screen.getByRole('button', { name: 'Create task' }));
    expect(saved()[0]).toMatchObject({ title: 'Book a haircut', description: 'Call **the salon**', priority: 0, schedule: null });
    await user.click(screen.getByRole('button', { name: 'Book a haircut' }));
    await user.clear(screen.getByRole('textbox', { name: /Title/ }));
    await user.type(screen.getByRole('textbox', { name: /Title/ }), 'Book an appointment');
    await user.click(screen.getByRole('button', { name: 'Close', exact: true }));
    expect(saved()).toHaveLength(1);
    expect(saved()[0].title).toBe('Book an appointment');
  });
  test('automatically saves edits while keeping the editor and focus intact', async () => {
    const { user } = await setup([task()]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel', exact: true })).not.toBeInTheDocument();
    const title = screen.getByRole('textbox', { name: /Title/ });
    await user.clear(title);
    await user.type(title, 'Automatically saved title');
    await waitFor(() => expect(saved()[0].title).toBe('Automatically saved title'), { timeout: 2000 });
    expect(screen.getByRole('dialog', { name: 'Edit task' })).toBeInTheDocument();
    expect(title).toHaveFocus();
    expect(screen.getByText('Saved', { exact: true })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Priority'), '0');
    await waitFor(() => expect(saved()[0].priority).toBe(0), { timeout: 2000 });
  });
  test('autosave failure keeps the draft open and can be retried', async () => {
    const { user } = await setup([task()]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    failWrites = true;
    await user.type(screen.getByLabelText('Description', { exact: true }), ' new notes');
    await waitFor(() => expect(screen.getByText('Not saved', { exact: true })).toBeInTheDocument(), { timeout: 2000 });
    expect(saved()[0].description).toBe('**Important** notes');
    expect(screen.getByLabelText('Description', { exact: true })).toHaveValue('**Important** notes new notes');
    failWrites = false;
    await user.click(screen.getByRole('button', { name: 'Retry', exact: true }));
    await waitFor(() => expect(saved()[0].description).toBe('**Important** notes new notes'));
    expect(screen.getByRole('dialog', { name: 'Edit task' })).toBeInTheDocument();
  });
  test('autosaving unrelated edits preserves an existing schedule from another day', async () => {
    const original = task({ schedule: { date: '2020-01-01', period: 'morning' } });
    const { user } = await setup([original]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    await user.type(screen.getByLabelText('Description', { exact: true }), ' more notes');
    await user.click(screen.getByRole('button', { name: 'Close', exact: true }));
    expect(saved()[0].schedule).toEqual(original.schedule);
  });
  test('new task drafts still require Create task and can be cancelled', async () => {
    const { user } = await setup();
    await user.click(screen.getByRole('button', { name: 'New task', exact: true }));
    await user.type(screen.getByRole('textbox', { name: /Title/ }), 'Uncreated draft');
    await new Promise(resolve => setTimeout(resolve, 700));
    expect(saved()).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Cancel', exact: true }));
    expect(saved()).toEqual([]);
  });
  test('supports Blocked and an Other link in the editor, Tasks, and My Day', async () => {
    const { user, container } = await setup([task()]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    await user.selectOptions(screen.getByLabelText('Status', { exact: true }), 'blocked');
    await addLink(user, 'other', 'https://example.com/notes');
    await user.click(screen.getByRole('button', { name: 'Close', exact: true }));
    expect(saved()[0]).toMatchObject({ status: 'blocked', links: [{ type: 'other', label: 'Other', url: 'https://example.com/notes' }] });
    expect(container.querySelectorAll('[data-status="blocked"] .task-card')).toHaveLength(1);
    const link = screen.getByRole('link', { name: 'Open Other link for Plan the release' });
    expect(link).toHaveAttribute('href', 'https://example.com/notes');
    expect(link).toHaveAttribute('target', '_blank');
    dragCard(container.querySelector('[data-status="blocked"] .task-card'), container.querySelector('[data-period="all-day"]'));
    await waitFor(() => expect(screen.getByLabelText('Status for Plan the release')).toHaveValue('blocked'));
    expect(screen.getByText('0 / 1')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Status for Plan the release'), 'done');
    expect(saved()[0].links.find(link => link.type === 'other').url).toBe('https://example.com/notes');
  });
  test('adds, previews, edits, and removes service links in both panes', async () => {
    const { user, container } = await setup([task()]);
    expect(screen.queryByRole('link', { name: /Open GitHub/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    await addLink(user, 'github', 'https://github.com/anlinc/my-daily');
    await addLink(user, 'confluence', 'https://team.atlassian.net/wiki/page');
    await addLink(user, 'codex', 'codex://threads/example');
    await user.click(screen.getByRole('button', { name: 'Close', exact: true }));
    const github = screen.getByRole('link', { name: 'Open GitHub link for Plan the release' });
    expect(github).toHaveAttribute('href', 'https://github.com/anlinc/my-daily');
    expect(github).toHaveAttribute('target', '_blank');
    expect(github).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: /Open Codex link/ })).toHaveAttribute('href', 'codex://threads/example');
    dragCard(container.querySelector('.tasks-pane .task-card'), container.querySelector('[data-period="all-day"]'));
    await waitFor(() => expect(container.querySelectorAll('.day-pane .task-links a')).toHaveLength(3));
    await user.selectOptions(screen.getByLabelText('Status for Plan the release'), 'done');
    expect(saved()[0].links.find(link => link.type === 'confluence').url).toBe('https://team.atlassian.net/wiki/page');
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    await user.click(screen.getByRole('button', { name: 'Edit link Codex', exact: true }));
    expect(screen.getByLabelText('Link URL')).toHaveValue('codex://threads/example');
    await user.type(screen.getByLabelText('Link label'), ' session');
    await user.click(screen.getByRole('button', { name: 'Update link', exact: true }));
    for (const label of ['GitHub', 'Confluence', 'Codex session']) await user.click(screen.getByRole('button', { name: `Remove link ${label}`, exact: true }));
    await user.click(screen.getByRole('button', { name: 'Close', exact: true }));
    expect(container.querySelector('.task-links')).toBeNull();
    expect(saved()[0].links).toBeUndefined();
  });
  test('rejects an unsafe URL without closing the editor or changing the task', async () => {
    const { user } = await setup([task()]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    await addLink(user, 'github', 'javascript:alert(1)');
    expect(screen.getByRole('dialog', { name: 'Edit task' })).toBeInTheDocument();
    expect(screen.getByText(/Enter a valid GitHub link/)).toBeInTheDocument();
    expect(saved()[0].links).toBeUndefined();
  });
  test('adds multiple labeled Slack links and preserves legacy links when editing', async () => {
    const { user, container } = await setup([task({ links: { github: 'https://github.com/anlinc/my-daily' } })]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    expect(screen.queryByLabelText('Link URL')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'GitHub', exact: true })).toHaveAttribute('href', 'https://github.com/anlinc/my-daily');
    await addLink(user, 'slack', 'https://team.slack.com/archives/C123/p123', 'Discussion');
    await addLink(user, 'slack', 'slack://channel?team=T1&id=C2', 'Team channel');
    await user.click(screen.getByRole('button', { name: 'Close', exact: true }));
    expect(saved()[0].links).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'Open Discussion link for Plan the release' })).toHaveAttribute('href', 'https://team.slack.com/archives/C123/p123');
    expect(screen.getByRole('link', { name: 'Open Team channel link for Plan the release' })).toHaveAttribute('title', 'Team channel');
    expect(screen.getByRole('link', { name: 'Open GitHub link for Plan the release' })).toBeInTheDocument();
    dragCard(container.querySelector('.tasks-pane .task-card'), container.querySelector('[data-period="all-day"]'));
    await waitFor(() => expect(container.querySelectorAll('.day-pane .task-links a')).toHaveLength(3));
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    await user.click(screen.getByRole('button', { name: 'Edit link Discussion' }));
    await user.selectOptions(screen.getByLabelText('Link category'), 'other');
    await user.clear(screen.getByLabelText('Link URL'));
    await user.type(screen.getByLabelText('Link URL'), 'https://example.com/discussion');
    await user.click(screen.getByRole('button', { name: 'Update link' }));
    await user.click(screen.getByRole('button', { name: 'Close', exact: true }));
    expect(saved()[0].links[1]).toEqual({ type: 'other', label: 'Discussion', url: 'https://example.com/discussion' });
  });
  test('cancelling a new link leaves existing links and the task unchanged', async () => {
    const original = task({ links: { codex: 'codex://threads/example' } });
    const { user } = await setup([original]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    await user.click(screen.getByRole('button', { name: '+link' }));
    await user.selectOptions(screen.getByLabelText('Link category'), 'slack');
    await user.type(screen.getByLabelText('Link label'), 'Unfinished');
    await user.click(screen.getByRole('button', { name: 'Cancel link' }));
    await user.click(screen.getByRole('button', { name: 'Close', exact: true }));
    expect(saved()).toEqual([original]);
  });
  test('adds arbitrary tags, groups multi-tag tasks, and counts unique tasks', async () => {
    const { user, container } = await setup([task(), task({ id: 'two', title: 'Other task', tags: ['Personal'] })]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    await user.type(screen.getByLabelText('Tags'), 'Engineering, Metrics{Enter}');
    expect(screen.getByRole('dialog', { name: 'Edit task' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Tags'), 'Personal');
    // Pending text is saved even without pressing Add tag.
    await user.click(screen.getByRole('button', { name: 'Close', exact: true }));
    expect(saved()[0].tags).toEqual(['Engineering, Metrics', 'Personal']);
    expect(container.querySelectorAll('.task-card .tag-chip')).toHaveLength(0);
    expect(container.querySelectorAll('[data-tag-group]')).toHaveLength(2);
    expect(container.querySelectorAll('[data-task-id="one"]')).toHaveLength(2);
    expect(container.querySelector('#task-count')).toHaveTextContent('2 tasks');
    expect(container.querySelector('.tasks-pane select[data-task-status]')).toBeNull();
    dragCard(container.querySelector('[data-task-id="one"]'), container.querySelector('[data-status="done"]'));
    await waitFor(() => expect(container.querySelectorAll('[data-status="done"] [data-task-id="one"]')).toHaveLength(2));
    dragCard(container.querySelector('[data-task-id="one"]'), container.querySelector('[data-period="all-day"]'));
    await waitFor(() => expect(container.querySelectorAll('.tasks-pane [data-task-id="one"]')).toHaveLength(0));
    expect(container.querySelectorAll('.day-pane [data-task-id="one"]')).toHaveLength(1);
    expect(saved()[0].tags).toEqual(['Engineering, Metrics', 'Personal']);
  });
  test('groups by status first, then tags, preserving independent tag collapse and drag updates', async () => {
    const { user, container } = await setup([task({ tags: ['Work', 'Shared'] })]);
    expect(container.querySelectorAll('#task-groups > [data-status]')).toHaveLength(5);
    const notStarted = container.querySelector('[data-status="not-started"]');
    const done = container.querySelector('[data-status="done"]');
    expect(notStarted.querySelectorAll('[data-tag-group]')).toHaveLength(2);
    expect(done.querySelector('.status-tags')).not.toBeVisible();
    dragCard(notStarted.querySelector('.task-card'), done);
    await waitFor(() => expect(saved()[0].status).toBe('done'));
    expect(saved()[0].tags).toEqual(['Work', 'Shared']);
    expect(notStarted.querySelectorAll('.task-card')).toHaveLength(0);
    expect(done.querySelectorAll('.task-card')).toHaveLength(2);
    const work = done.querySelector('[data-tag-group="tag:work"]');
    const shared = done.querySelector('[data-tag-group="tag:shared"]');
    await user.click(within(work).getByRole('button', { name: /^Work/ }));
    expect(work.querySelector('.group-tasks')).not.toBeVisible();
    expect(shared.querySelector('.group-tasks')).toBeVisible();
    await user.click(within(done).getByRole('button', { name: /^Done/ }));
    expect(shared.querySelector('.group-tasks')).not.toBeVisible();
  });
  test('dropping on a tag adds it, updates status once, and preserves other tags and fields', async () => {
    const original = task({ tags: ['Work'], links: { github: 'https://github.com/anlinc/my-daily' } });
    const { container } = await setup([original, task({ id: 'target', title: 'Personal target', status: 'in-progress', tags: ['Personal'] })]);
    const target = container.querySelector('[data-status="in-progress"] [data-tag-group="tag:personal"]');
    const accepted = dragCard(container.querySelector('[data-task-id="one"]'), target);
    expect(accepted).toBe(true);
    await waitFor(() => expect(saved()[0]).toMatchObject({ ...original, status: 'in-progress', tags: ['Work', 'Personal'] }));
    expect(revision).toBe(1); // Nested status drop must not submit another write.
    expect(container.querySelectorAll('[data-status="in-progress"] [data-task-id="one"]')).toHaveLength(2);
    expect(container.querySelectorAll('[data-status="not-started"] [data-task-id="one"]')).toHaveLength(0);
    expect(container.querySelector('.tasks-pane select[data-task-status]')).toBeNull();
  });
  test('dropping on Untagged clears tags, including when the target group is collapsed', async () => {
    const { user, container } = await setup([task({ tags: ['Work', 'Personal'] }), task({ id: 'target', title: 'No tags yet' })]);
    const target = container.querySelector('[data-tag-group="untagged"]');
    await user.click(within(target).getByRole('button', { name: /Untagged/ }));
    expect(target.querySelector('.group-tasks')).not.toBeVisible();
    dragCard(container.querySelector('[data-task-id="one"]'), target);
    await waitFor(() => expect(saved()[0].tags).toBeUndefined());
    expect(saved()[0].status).toBe('not-started');
    expect(container.querySelectorAll('[data-tag-group="untagged"] .task-card')).toHaveLength(2);
  });
  test('rejects dragging a My Day task into a tag group', async () => {
    const original = scheduled({ tags: ['Work'] });
    const { container } = await setup([original, task({ id: 'target', title: 'Personal target', tags: ['Personal'] })]);
    expect(dragCard(container.querySelector('.day-pane .task-card'), container.querySelector('[data-tag-group="tag:personal"]'))).toBe(false);
    expect(saved()[0]).toEqual(original);
  });
  test('removes tags and returns the task to Untagged', async () => {
    const { user, container } = await setup([task({ tags: ['Work'] })]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    await user.type(screen.getByLabelText('Tags'), ' work {Enter}');
    expect(screen.getAllByRole('button', { name: /Remove tag/ })).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Remove tag Work' }));
    await user.click(screen.getByRole('button', { name: 'Close', exact: true }));
    expect(saved()[0].tags).toBeUndefined();
    expect(container.querySelector('[data-tag-group="tag:work"]')).toBeNull();
    expect(container.querySelectorAll('[data-tag-group="untagged"] .task-card')).toHaveLength(1);
  });
  test('clicking the backdrop saves pending edits before closing', async () => {
    const { user } = await setup([task()]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    await user.type(screen.getByLabelText('Description', { exact: true }), ' outside close');
    const dialog = screen.getByRole('dialog', { name: 'Edit task' });
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue({ left: 100, right: 500, top: 100, bottom: 600 });
    fireEvent(dialog, new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 20, clientY: 20 }));
    fireEvent.click(dialog, { clientX: 20, clientY: 20 });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit task' })).not.toBeInTheDocument());
    expect(saved()[0].description).toBe('**Important** notes outside close');
  });
  test('inside clicks and selections ending outside keep the editor open', async () => {
    const { user } = await setup([task()]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit task' });
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue({ left: 100, right: 500, top: 100, bottom: 600 });
    fireEvent(dialog, new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 110, clientY: 110 }));
    fireEvent.click(dialog, { clientX: 110, clientY: 110 });
    expect(dialog).toBeInTheDocument();
    fireEvent(screen.getByLabelText('Description', { exact: true }), new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 150, clientY: 150 }));
    fireEvent.click(dialog, { clientX: 20, clientY: 20 });
    expect(dialog).toBeInTheDocument();
  });
  test('backdrop closing keeps the draft open when saving fails', async () => {
    const { user } = await setup([task()]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    failWrites = true;
    await user.type(screen.getByLabelText('Description', { exact: true }), ' keep draft');
    const dialog = screen.getByRole('dialog', { name: 'Edit task' });
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue({ left: 100, right: 500, top: 100, bottom: 600 });
    fireEvent(dialog, new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 20, clientY: 20 }));
    fireEvent.click(dialog, { clientX: 20, clientY: 20 });
    await waitFor(() => expect(screen.getByText('Not saved', { exact: true })).toBeInTheDocument());
    expect(dialog).toBeInTheDocument();
    expect(screen.getByLabelText('Description', { exact: true })).toHaveValue('**Important** notes keep draft');
    expect(saved()[0].description).toBe('**Important** notes');
  });
  test('flushes pending edits when the editor is closed', async () => {
    const original = task();
    const { user } = await setup([original]);
    await user.click(screen.getByRole('button', { name: original.title }));
    await user.type(screen.getByLabelText('Description', { exact: true }), ' unsaved');
    await user.click(screen.getByRole('button', { name: 'Close', exact: true }));
    expect(saved()).toEqual([{ ...original, description: original.description + ' unsaved' }]);
    expect(screen.queryByRole('dialog', { name: 'Edit task' })).not.toBeInTheDocument();
  });
  test('previews Markdown and saves the original source even when Preview is selected', async () => {
    const { user, container } = await setup([task()]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    const input = screen.getByLabelText('Description', { exact: true });
    fireEvent.change(input, { target: { value: '## Checklist\n\n- [x] **Ready**\n\n<script>window.injected=true</script>' } });
    await user.click(screen.getByRole('tab', { name: 'Preview' }));
    expect(within(screen.getByRole('tabpanel', { name: 'Preview' })).getByRole('heading', { name: 'Checklist' })).toBeInTheDocument();
    expect(container.querySelector('#description-preview strong')).toHaveTextContent('Ready');
    expect(container.querySelector('#description-preview script')).toBeNull();
    expect(container.querySelector('#description-preview input')).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Close', exact: true }));
    expect(saved()[0].description).toContain('## Checklist');
    expect(saved()[0].description).toContain('<script>');
  });
  test('keeps keyboard tab switching and unsaved Markdown intact', async () => {
    const { user } = await setup([task()]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    await user.click(screen.getByRole('tab', { name: 'Preview' }));
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Markdown' })).toHaveFocus();
    expect(screen.getByLabelText('Description', { exact: true })).toHaveValue('**Important** notes');
  });
  test('uses and destroys the calendar widget with the editor', async () => {
    const { user, container } = await setup([task({ dueDate: '2026-12-15' })]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    expect(screen.getByLabelText('Due date', { exact: true })).toHaveValue('Dec 15, 2026');
    expect(container.querySelectorAll('.flatpickr-calendar')).toHaveLength(1);
    const input = container.querySelector('input[name="dueDate"]');
    act(() => input._flatpickr.setDate('2026-12-20', true));
    await user.click(screen.getByRole('button', { name: 'Close', exact: true }));
    expect(saved()[0].dueDate).toBe('2026-12-20');
    expect(container.querySelectorAll('.flatpickr-calendar')).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    expect(container.querySelectorAll('.flatpickr-calendar')).toHaveLength(1);
  });
  test('schedules tasks only once and moves them between day sections', async () => {
    const { container } = await setup([task()]);
    expect(dragCard(container.querySelector('.tasks-pane .task-card'), container.querySelector('[data-period="all-day"]'))).toBe(true);
    await waitFor(() => expect(container.querySelectorAll('.tasks-pane .task-card')).toHaveLength(0));
    expect(saved()[0].schedule).toEqual({ date: localDate(), period: 'all-day' });
    dragCard(container.querySelector('.day-pane .task-card'), container.querySelector('[data-period="evening"]'));
    await waitFor(() => expect(container.querySelectorAll('[data-period="evening"] .task-card')).toHaveLength(1));
    expect(saved()).toHaveLength(1);
  });
  test('rejects dragging My Day tasks into Tasks or the collapsed folder', async () => {
    const original = scheduled();
    const { container, user } = await setup([original]);
    expect(dragCard(container.querySelector('.day-pane .task-card'), container.querySelector('.tasks-pane'))).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Collapse Tasks' }));
    expect(dragCard(container.querySelector('.day-pane .task-card'), screen.getByRole('button', { name: 'Expand Tasks' }))).toBe(false);
    expect(saved()).toEqual([original]);
  });
  test('updates scheduled status and progress while keeping the card focused', async () => {
    const { user, container } = await setup([scheduled()]);
    const select = screen.getByLabelText('Status for Plan the release');
    await user.selectOptions(select, 'done');
    expect(select).toHaveFocus();
    expect(screen.getByText('1 / 1')).toBeInTheDocument();
    expect(saved()[0]).toMatchObject({ status: 'done', schedule: { date: localDate(), period: 'all-day' } });
    expect(container.querySelectorAll('.tasks-pane .task-card')).toHaveLength(0);
  });
  test('returns a task to its tag group with ×, including while collapsed', async () => {
    const { user, container } = await setup([scheduled({ status: 'done', tags: ['Work'] })]);
    await user.click(screen.getByRole('button', { name: 'Collapse Tasks' }));
    await user.click(screen.getByRole('button', { name: 'Remove Plan the release from My Day' }));
    expect(saved()[0]).toMatchObject({ schedule: null, status: 'done' });
    expect(container.querySelectorAll('[data-tag-group="tag:work"] .task-card')).toHaveLength(1);
    expect(container.querySelector('#task-groups')).not.toBeVisible();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Expand Tasks' })).toHaveFocus());
  });
  test('changes backlog status without changing tag grouping', async () => {
    const { user, container } = await setup([task({ tags: ['Work'] })]);
    dragCard(container.querySelector('.tasks-pane .task-card'), container.querySelector('[data-status="in-progress"]'));
    await waitFor(() => expect(saved()[0]).toMatchObject({ status: 'in-progress', schedule: null, tags: ['Work'] }));
    expect(container.querySelectorAll('[data-tag-group="tag:work"] .task-card')).toHaveLength(1);
  });
  test('deletes a scheduled task from storage and My Day', async () => {
    const { user, container } = await setup([scheduled()]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    await user.click(screen.getByRole('button', { name: 'Delete task' }));
    expect(saved()).toEqual([]);
    expect(container.querySelectorAll('.task-card')).toHaveLength(0);
  });
  test('deleting with a pending autosave cannot recreate the task', async () => {
    const { user } = await setup([task()]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    await user.type(screen.getByLabelText('Description', { exact: true }), ' pending');
    await user.click(screen.getByRole('button', { name: 'Delete task' }));
    await waitFor(() => expect(saved()).toEqual([]));
    await new Promise(resolve => setTimeout(resolve, 700));
    expect(saved()).toEqual([]);
    const writes = fetch.mock.calls.filter(([, options]) => options.method === 'PUT');
    expect(writes).toHaveLength(1);
  });
  test('requires confirmation to clear all tasks', async () => {
    const original = [task(), scheduled({ id: 'two', title: 'Focus' })];
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { user, container } = await setup(original);
    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(saved()).toEqual(original);
    confirm.mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(saved()).toEqual([]);
    expect(container.querySelectorAll('.task-card')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeDisabled();
  });
  test('keeps folder and tag collapse states when tasks update', async () => {
    const { user, container } = await setup([task({ tags: ['Work'] }), scheduled({ id: 'two', title: 'Focus' })]);
    await user.click(screen.getByRole('button', { name: /Work/ }));
    await user.click(screen.getByRole('button', { name: 'Collapse Tasks' }));
    await user.selectOptions(screen.getByLabelText('Status for Focus'), 'done');
    expect(container.querySelector('#task-groups')).not.toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Expand Tasks' }));
    expect(container.querySelector('[data-tag-group="tag:work"] .group-tasks')).not.toBeVisible();
  });
  test('keeps a stale editor draft and prevents overwriting another tab’s changes', async () => {
    const { user, container } = await setup([task()]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    const external = scheduled({ title: 'External task' });
    broadcast(JSON.stringify([external]));
    await waitFor(() => expect(screen.getByRole('button', { name: 'External task' })).toBeInTheDocument());
    expect(screen.getByRole('dialog', { name: 'Edit task' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Description', { exact: true }), ' my draft');
    await user.click(screen.getByRole('button', { name: 'Close', exact: true }));
    expect(screen.getByRole('dialog', { name: 'Edit task' })).toBeInTheDocument();
    expect(saved()).toEqual([external]);
    expect(container.querySelector('#storage-warning')).toHaveTextContent('another tab');
    await user.click(screen.getByRole('button', { name: 'Discard unsaved changes' }));
    expect(screen.queryByRole('dialog', { name: 'Edit task' })).not.toBeInTheDocument();
  });
  test('keeps tasks disabled when the database cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Offline')));
    render(<App />);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Tasks could not be loaded'));
    expect(screen.getByRole('button', { name: 'New task', exact: true })).toBeDisabled();
  });
  test('preserves tasks and shows a warning when database writes fail', async () => {
    const original = scheduled();
    const { user } = await setup([original]);
    failWrites = true;
    await user.selectOptions(screen.getByLabelText('Status for Plan the release'), 'done');
    expect(saved()).toEqual([original]);
    expect(screen.getByLabelText('Status for Plan the release')).toHaveValue('not-started');
    expect(screen.getByRole('alert')).toHaveTextContent('could not be saved');
  });
});
