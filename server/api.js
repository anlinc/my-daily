import express from 'express';

export function taskApi(store) {
  const api = express();
  api.disable('x-powered-by');
  api.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const host = req.headers.host;
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host || '') || (req.headers.origin && req.headers.origin !== `http://${host}`)) return res.status(403).json({ error: 'Same-origin requests only.' });
    if (['POST', 'PUT'].includes(req.method) && !req.is('application/json')) return res.status(415).json({ error: 'Expected JSON.' });
    next();
  }, express.json({ limit: '10mb' }));
  api.get('/api/tasks', (_req, res) => res.json(store.read()));
  api.get('/api/days/:day', (req, res) => res.json({ tasks: store.history(req.params.day) }));
  api.post('/api/day/rollover', (req, res) => res.json(store.rollover(req.body?.date, req.body?.timeZone)));
  api.post('/api/day/import', (req, res) => res.json(store.importYesterday(req.body?.date)));
  function taskList(action) {
    return (req, res) => {
      if (!Array.isArray(req.body?.tasks)) return res.status(400).json({ error: 'Expected a task list.' });
      res.json(action(req.body));
    };
  }
  api.put('/api/tasks', taskList(body => store.write(body.tasks, body.revision, body.date)));
  api.post('/api/migrate', taskList(body => store.migrate(body.tasks, body.date)));
  api.use('/api', (_req, res) => res.status(404).json({ error: 'Unknown API route.' }));
  api.use((error, _req, res, _next) => {
    if (error.status === 409) return res.status(409).json({ error: error.message, ...store.read() });
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Task data exceeds 10 MB.' });
    if (!error.code) return res.status(400).json({ error: error.message });
    console.error('Task database request failed:', error.message);
    res.status(500).json({ error: 'The task database could not be accessed. Check the server terminal and available disk space.' });
  });
  return api;
}
