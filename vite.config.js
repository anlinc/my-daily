import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { taskStorage } from './server/plugin.js';

export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'test' ? [] : [taskStorage()])],
  server: {
    host: '127.0.0.1', port: 3000, strictPort: true,
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/imports/**', '**/*.sqlite*', '**/*.db*', '**/*.backups/**'] },
  },
  preview: { host: '127.0.0.1', port: 3000, strictPort: true },
  test: {
    environment: 'jsdom', setupFiles: ['./src/test-setup.js'],
    include: ['src/**/*.test.{js,jsx}', 'server/**/*.test.js'],
  },
}));
