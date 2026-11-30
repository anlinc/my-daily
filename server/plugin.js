import { openStore } from './database.js';
import { taskApi } from './api.js';
import { startDayClock } from './day-clock.js';

export function taskStorage() {
  function configure(server) {
    const store = openStore();
    console.log(`Task database: ${store.filename}`);
    const stopDayClock = startDayClock(store);
    server.middlewares.use(taskApi(store));
    server.httpServer?.once('close', () => { stopDayClock(); store.close(); });
  }
  return { name: 'my-daily-task-storage', configureServer: configure, configurePreviewServer: configure };
}
