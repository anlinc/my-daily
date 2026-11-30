import { useCallback, useEffect, useRef, useState } from 'react';
import { readTasks, STORAGE_KEY } from '../model.js';

const LOAD_ERROR = 'Saved tasks could not be loaded. To protect them, changes are disabled. Check browser storage access or back up and repair the my-daily.tasks.v1 entry before reloading.';

export function useTasks() {
  const [state, setState] = useState(() => {
    try { return { tasks: readTasks(localStorage.getItem(STORAGE_KEY)), readOnly: false, warning: '' }; }
    catch { return { tasks: [], readOnly: true, warning: LOAD_ERROR }; }
  });
  const current = useRef(state);
  current.current = state;
  const [announcement, setAnnouncement] = useState('');
  const [externalRevision, setExternalRevision] = useState(0);

  const commit = useCallback((update, message) => {
    if (current.current.readOnly) return false;
    const tasks = update(current.current.tasks);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)); }
    catch {
      setState(previous => ({ ...previous, warning: 'Your change could not be saved. Your previous tasks are unchanged. Check available browser storage and try again.' }));
      return false;
    }
    const next = { tasks, readOnly: false, warning: '' };
    current.current = next;
    setState(next);
    setAnnouncement(message);
    return true;
  }, []);

  useEffect(() => {
    function synchronize(event) {
      if (event.key !== STORAGE_KEY && event.key !== null) return;
      let next;
      try { next = { tasks: readTasks(localStorage.getItem(STORAGE_KEY)), readOnly: false, warning: '' }; }
      catch { next = { ...current.current, readOnly: true, warning: LOAD_ERROR }; }
      current.current = next;
      setState(next);
      setExternalRevision(value => value + 1);
      setAnnouncement('Tasks updated from another tab.');
    }
    window.addEventListener('storage', synchronize);
    return () => window.removeEventListener('storage', synchronize);
  }, []);

  return { ...state, commit, announcement, externalRevision };
}
