import { useCallback, useEffect, useRef, useState } from 'react';
import { readTasks, STORAGE_KEY } from '../model.js';

async function request(path, options = {}) {
  const response = await fetch(path, { ...options, headers: { 'Content-Type': 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(15000) });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error || 'Task request failed.'), { data, status: response.status });
  return { tasks: readTasks(JSON.stringify(data.tasks)), revision: data.revision };
}

export function useTasks() {
  const [state, setState] = useState({ tasks: [], revision: null, readOnly: true, warning: 'Loading tasks…' });
  const current = useRef(state);
  const busy = useRef(false);
  const alive = useRef(false);
  const [announcement, setAnnouncement] = useState('');
  const [externalRevision, setExternalRevision] = useState(0);
  const publish = useCallback(next => { current.current = next; if (alive.current) setState(next); }, []);

  useEffect(() => {
    let cancelled = false;
    alive.current = true;
    async function initialize() {
      try {
        let data = await request('/api/tasks');
        let warning = '';
        let raw;
        try { raw = localStorage.getItem(STORAGE_KEY); }
        catch { warning = 'Browser storage is unavailable. SQLite tasks are loaded, but any old browser tasks could not be checked for migration.'; }
        if (raw !== null && raw !== undefined) {
          try {
            const legacy = readTasks(raw);
            if (legacy.length) data = await request('/api/migrate', { method: 'POST', body: JSON.stringify({ tasks: legacy }) });
            // Only clear legacy storage after the server has acknowledged it. The server also
            // remembers migration snapshots, so blocked removals cannot resurrect deleted tasks.
            try { localStorage.removeItem(STORAGE_KEY); } catch { /* Server records make retries safe. */ }
          } catch (error) { warning = `Existing browser tasks could not be migrated: ${error.message} The browser copy is unchanged. Reload to retry.`; }
        }
        if (!cancelled) publish({ ...data, readOnly: false, warning });
      } catch (error) {
        if (!cancelled) publish({ ...current.current, readOnly: true, warning: `Tasks could not be loaded. Make sure npm start is running, then reload. ${error.message}` });
      }
    }
    initialize();
    async function synchronize() {
      if (busy.current || current.current.revision === null) return;
      try {
        const data = await request('/api/tasks');
        if (cancelled || busy.current) return;
        if (data.revision > current.current.revision) {
          publish({ ...data, readOnly: false, warning: '' });
          setExternalRevision(value => value + 1);
          setAnnouncement('Tasks updated from another tab.');
        } else if (current.current.readOnly) publish({ ...current.current, readOnly: false, warning: '' });
      } catch {
        if (!cancelled && !busy.current) publish({ ...current.current, readOnly: true, warning: 'Connection to the task database was lost. Your saved tasks are safe. Reconnecting…' });
      }
    }
    const interval = setInterval(synchronize, 3000);
    window.addEventListener('focus', synchronize);
    return () => { cancelled = true; alive.current = false; clearInterval(interval); window.removeEventListener('focus', synchronize); };
  }, [publish]);

  const commit = useCallback(async (update, message) => {
    if (current.current.readOnly || busy.current) return false;
    const previous = current.current;
    let tasks;
    try { tasks = update(previous.tasks); }
    catch (error) { publish({ ...previous, warning: `Your change could not be saved. ${error.message}` }); return false; }
    busy.current = true;
    publish({ ...previous, readOnly: true });
    try {
      const data = await request('/api/tasks', { method: 'PUT', body: JSON.stringify({ tasks, revision: previous.revision }) });
      publish({ ...data, readOnly: false, warning: '' });
      if (alive.current) setAnnouncement(message);
      return true;
    } catch (error) {
      if (error.status === 409) {
        publish({ tasks: readTasks(JSON.stringify(error.data.tasks)), revision: error.data.revision, readOnly: false, warning: error.message });
        // Keep the editor draft open so it can be retried against the latest version.
      } else publish({ ...previous, readOnly: false, warning: `Your change could not be saved. Previous tasks are unchanged. ${error.message}` });
      return false;
    } finally { busy.current = false; }
  }, [publish]);

  return { ...state, commit, announcement, externalRevision };
}
