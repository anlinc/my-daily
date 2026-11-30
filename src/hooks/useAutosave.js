import { useCallback, useEffect, useRef, useState } from 'react';
import equal from 'fast-deep-equal';
import { useDebouncedCallback } from 'use-debounce';
import { validateTask } from '../model.js';

export function useAutosave({ value, task, onSave }) {
  const enabled = Boolean(task);
  const latest = useRef(value);
  const saveCallback = useRef(onSave);
  const expected = useRef(task);
  const saved = useRef(task ? validateTask(task) : null);
  const debounce = useRef(null);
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
    debounce.current?.cancel();
    if (!enabled || paused.current) return Promise.resolve(false);
    if (inFlight.current) return inFlight.current;
    const job = Promise.resolve().then(async () => {
      try {
        while (!paused.current && mounted.current) {
          const next = validateTask(latest.current);
          if (equal(next, saved.current)) { feedback('saved'); return true; }
          feedback('saving');
          if (!await saveCallback.current(next, expected.current)) throw new Error('Changes could not be saved. Retry, or discard unsaved changes to reopen the latest saved task.');
          expected.current = next;
          saved.current = next;
          // Edits made during the request are saved next, never in parallel.
        }
        return false;
      } catch (failure) { feedback('error', failure.message); return false; }
    }).finally(() => { inFlight.current = null; });
    inFlight.current = job;
    return job;
  }, [enabled]);
  const saveLater = useDebouncedCallback(flush, 600);
  debounce.current = saveLater;
  const stop = useCallback(async () => {
    paused.current = true;
    debounce.current?.cancel();
    if (inFlight.current) await inFlight.current;
  }, []);
  const resume = useCallback(() => { paused.current = false; }, []);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; debounce.current?.cancel(); };
  }, []);
  useEffect(() => {
    if (!enabled || paused.current) return;
    try {
      if (equal(validateTask(latest.current), saved.current) && !inFlight.current) { feedback('saved'); return; }
    } catch { /* Show incomplete-field validation after the typing pause. */ }
    feedback(inFlight.current ? 'saving' : 'pending');
    saveLater();
    return () => debounce.current?.cancel();
  }, [enabled, fingerprint, saveLater]);
  useEffect(() => {
    if (!enabled) return;
    function beforeUnload(event) {
      let dirty = true;
      try { dirty = !equal(validateTask(latest.current), saved.current); } catch { /* Invalid edits are still unsaved. */ }
      if (dirty || inFlight.current) { event.preventDefault(); event.returnValue = ''; }
    }
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [enabled]);
  return { status, error, flush, stop, resume };
}
