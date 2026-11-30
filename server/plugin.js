import { openStore } from './database.js';
import { taskApi } from './api.js';

export function taskStorage() {
  function configure(server) {
    const store = openStore();
    console.log(`Task database: ${store.filename}`);
    server.middlewares.use(taskApi(store));
    server.httpServer?.once('close', () => store.close());
  }
  return { name: 'my-daily-task-storage', configureServer: configure, configurePreviewServer: configure };
}
