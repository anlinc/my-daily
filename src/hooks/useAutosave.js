import { useCallback, useEffect, useRef, useState } from 'react';
import { validateTask } from '../model.js';

export function useAutosave({ value, task, onSave }) {
  const enabled = Boolean(task);
  const latest = useRef(value);
  const saveCallback = useRef(onSave);
  const expected = useRef(task);
  const savedKey = useRef(task ? JSON.stringify(validateTask(task)) : '');
  const timer = useRef(null);
  const inFlight = useRef(null);
  const paused = useRef(false);
  const mounted = useRef(false);
  const [status, setStatus] = useState('saved');
  const [error, setError] = useState('');
  latest.current = value;
  saveCallback.current = onSave;
  const fingerprint = JSON.stringify(value);
  function feedback(next, message = '') { if (mounted.current) { setStatus(next); setError(message); } }
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    if (!enabled || paused.current) return Promise.resolve(false);
    if (inFlight.current) return inFlight.current;
    const job = Promise.resolve().then(async () => {
      try {
        while (!paused.current && mounted.current) {
          const next = validateTask(latest.current);
          const key = JSON.stringify(next);
          if (key === savedKey.current) { feedback('saved'); return true; }
          feedback('saving');
          if (!await saveCallback.current(next, expected.current)) throw new Error('Changes could not be saved. Retry, or discard unsaved changes to reopen the latest saved task.');
          expected.current = next;
          savedKey.current = key;
          // Edits made during the request are saved next, never in parallel.
        }
        return false;
      } catch (failure) { feedback('error', failure.message); return false; }
    }).finally(() => { inFlight.current = null; });
    inFlight.current = job;
    return job;
  }, [enabled]);
  const stop = useCallback(async () => {
    paused.current = true;
    clearTimeout(timer.current);
    if (inFlight.current) await inFlight.current;
  }, []);
  const resume = useCallback(() => { paused.current = false; }, []);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; clearTimeout(timer.current); };
  }, []);
  useEffect(() => {
    if (!enabled || paused.current) return;
    try {
      if (JSON.stringify(validateTask(latest.current)) === savedKey.current && !inFlight.current) { feedback('saved'); return; }
    } catch { /* Show incomplete-field validation after the typing pause. */ }
    feedback(inFlight.current ? 'saving' : 'pending');
    timer.current = setTimeout(flush, 600);
    return () => clearTimeout(timer.current);
  }, [enabled, fingerprint, flush]);
  useEffect(() => {
    if (!enabled) return;
    function beforeUnload(event) {
      let dirty = true;
      try { dirty = JSON.stringify(validateTask(latest.current)) !== savedKey.current; } catch { /* Invalid edits are still unsaved. */ }
      if (dirty || inFlight.current) { event.preventDefault(); event.returnValue = ''; }
    }
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [enabled]);
  return { status, error, flush, stop, resume };
}
