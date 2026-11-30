export function taskApi(store) {
  return async (req, res, next) => {
    const path = req.url.split('?')[0];
    if (!path.startsWith('/api/')) return next();
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    const send = (status, body) => { res.statusCode = status; res.end(JSON.stringify(body)); };
    // Local API is same-origin only; no cross-origin or form writes.
    const host = req.headers.host;
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host || '') || (req.headers.origin && req.headers.origin !== `http://${host}`)) return send(403, { error: 'Same-origin requests only.' });
    try {
      if (path === '/api/tasks' && req.method === 'GET') return send(200, store.read());
      if (path.startsWith('/api/days/') && req.method === 'GET') {
        try { return send(200, { tasks: store.history(path.slice('/api/days/'.length)) }); }
        catch (error) { if (!error.code) return send(400, { error: error.message }); throw error; }
      }
      if (!((path === '/api/tasks' && req.method === 'PUT') || (['/api/migrate', '/api/day/rollover', '/api/day/import'].includes(path) && req.method === 'POST'))) return send(404, { error: 'Unknown API route.' });
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') return send(415, { error: 'Expected JSON.' });
      let size = 0; const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 10 * 1024 * 1024) return send(413, { error: 'Task data exceeds 10 MB.' });
        chunks.push(chunk);
      }
      let body;
      try { body = JSON.parse(Buffer.concat(chunks).toString()); }
      catch { return send(400, { error: 'Invalid JSON.' }); }
      if (!['/api/day/rollover', '/api/day/import'].includes(path) && !Array.isArray(body?.tasks)) return send(400, { error: 'Expected a task list.' });
      try {
        if (path === '/api/day/rollover') return send(200, store.rollover(body?.date, body?.timeZone));
        if (path === '/api/day/import') return send(200, store.importYesterday(body?.date));
        return send(200, path === '/api/migrate' ? store.migrate(body.tasks, body.date) : store.write(body.tasks, body.revision, body.date));
      }
      catch (error) {
        if (error.status === 409) return send(409, { error: error.message, ...store.read() });
        if (!error.code) return send(400, { error: error.message });
        throw error;
      }
    } catch (error) {
      console.error('Task database request failed:', error.message);
      send(500, { error: 'The task database could not be accessed. Check the server terminal and available disk space.' });
    }
  };
}
