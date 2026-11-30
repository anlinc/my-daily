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
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(saved()).toHaveLength(1);
    expect(saved()[0].title).toBe('Book an appointment');
  });
  test('adds, previews, edits, and removes service links in both panes', async () => {
    const { user, container } = await setup([task()]);
    expect(screen.queryByRole('link', { name: /Open GitHub/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    await user.type(screen.getByLabelText('GitHub link'), 'https://github.com/anlinc/my-daily');
    await user.type(screen.getByLabelText('Confluence link'), 'https://team.atlassian.net/wiki/page');
    await user.type(screen.getByLabelText('Codex link'), 'codex://threads/example');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const github = screen.getByRole('link', { name: 'Open GitHub link for Plan the release' });
    expect(github).toHaveAttribute('href', 'https://github.com/anlinc/my-daily');
    expect(github).toHaveAttribute('target', '_blank');
    expect(github).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: /Open Codex link/ })).toHaveAttribute('href', 'codex://threads/example');
    dragCard(container.querySelector('.tasks-pane .task-card'), container.querySelector('[data-period="all-day"]'));
    await waitFor(() => expect(container.querySelectorAll('.day-pane .task-links a')).toHaveLength(3));
    await user.selectOptions(screen.getByLabelText('Status for Plan the release'), 'done');
    expect(saved()[0].links.confluence).toBe('https://team.atlassian.net/wiki/page');
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    expect(screen.getByLabelText('Codex link')).toHaveValue('codex://threads/example');
    await user.clear(screen.getByLabelText('GitHub link'));
    await user.clear(screen.getByLabelText('Confluence link'));
    await user.clear(screen.getByLabelText('Codex link'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(container.querySelector('.task-links')).toBeNull();
    expect(saved()[0].links).toBeUndefined();
  });
  test('rejects an unsafe URL without closing the editor or changing the task', async () => {
    const { user } = await setup([task()]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    await user.type(screen.getByLabelText('GitHub link'), 'javascript:alert(1)');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByRole('dialog', { name: 'Edit task' })).toBeInTheDocument();
    expect(screen.getByText(/Enter a valid GitHub link/)).toBeInTheDocument();
    expect(saved()[0].links).toBeUndefined();
  });
  test('cancels edits without persisting the draft', async () => {
    const original = task();
    const { user } = await setup([original]);
    await user.click(screen.getByRole('button', { name: original.title }));
    await user.type(screen.getByLabelText('Description', { exact: true }), ' unsaved');
    await user.click(screen.getByRole('button', { name: 'Cancel', exact: true }));
    expect(saved()).toEqual([original]);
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
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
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
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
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
  test('rejects dragging My Day tasks into a status category or collapsed folder', async () => {
    const original = scheduled();
    const { container, user } = await setup([original]);
    expect(dragCard(container.querySelector('.day-pane .task-card'), container.querySelector('[data-status="done"]'))).toBe(false);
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
  test('returns a task to its current status group with ×, including while collapsed', async () => {
    const { user, container } = await setup([scheduled({ status: 'done' })]);
    await user.click(screen.getByRole('button', { name: 'Collapse Tasks' }));
    await user.click(screen.getByRole('button', { name: 'Remove Plan the release from My Day' }));
    expect(saved()[0]).toMatchObject({ schedule: null, status: 'done' });
    expect(container.querySelectorAll('#group-done .task-card')).toHaveLength(1);
    expect(container.querySelector('#task-groups')).not.toBeVisible();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Expand Tasks' })).toHaveFocus());
  });
  test('changes backlog status by dragging between categories', async () => {
    const { container } = await setup([task()]);
    dragCard(container.querySelector('.tasks-pane .task-card'), container.querySelector('[data-status="in-progress"]'));
    await waitFor(() => expect(saved()[0]).toMatchObject({ status: 'in-progress', schedule: null }));
    expect(container.querySelectorAll('#group-in-progress .task-card')).toHaveLength(1);
  });
  test('deletes a scheduled task from storage and My Day', async () => {
    const { user, container } = await setup([scheduled()]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    await user.click(screen.getByRole('button', { name: 'Delete task' }));
    expect(saved()).toEqual([]);
    expect(container.querySelectorAll('.task-card')).toHaveLength(0);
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
  test('keeps folder and group collapse states when tasks update', async () => {
    const { user, container } = await setup([scheduled()]);
    await user.click(screen.getByRole('button', { name: /Not started/ }));
    await user.click(screen.getByRole('button', { name: 'Collapse Tasks' }));
    await user.selectOptions(screen.getByLabelText('Status for Plan the release'), 'done');
    expect(container.querySelector('#task-groups')).not.toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Expand Tasks' }));
    expect(container.querySelector('#group-not-started')).not.toBeVisible();
    expect(container.querySelector('#group-done')).not.toBeVisible();
  });
  test('updates from another tab and closes a stale editor', async () => {
    const { user, container } = await setup([task()]);
    await user.click(screen.getByRole('button', { name: 'Plan the release' }));
    broadcast(JSON.stringify([scheduled({ title: 'External task' })]));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit task' })).not.toBeInTheDocument());
    expect(container.querySelectorAll('.day-pane .task-card')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'External task' })).toBeInTheDocument();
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
