// @vitest-environment node
import { expect, test } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createServer } from 'node:net';
const exec = promisify(execFile);
const root = resolve(import.meta.dirname, '..');

async function freePort() {
  const server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

test('installed service survives launcher exit, recovers crashes, preserves tasks, and respects stop/uninstall', async () => {
  const home = mkdtempSync(join(tmpdir(), "mydaily home '"));
  const port = await freePort();
  // The service test uses a tiny fixture bundle so npm test also works before npm run build.
  const source = join(home, 'source'); mkdirSync(source);
  for (const folder of ['server', 'cli', 'scripts']) cpSync(join(root, folder), join(source, folder), { recursive: true });
  mkdirSync(join(source, 'src'));
  for (const name of ['model.js', 'dates.js']) cpSync(join(root, 'src', name), join(source, 'src', name));
  for (const name of ['package.json', 'package-lock.json']) cpSync(join(root, name), join(source, name));
  mkdirSync(join(source, 'dist')); writeFileSync(join(source, 'dist/index.html'), '<div id="root"></div>');
  const fakeBin = join(home, 'bin'); mkdirSync(fakeBin);
  const cronfile = join(home, 'crontab'); writeFileSync(cronfile, '# Existing user jobs\n0 1 * * * true\n');
  writeFileSync(join(fakeBin, 'crontab'), '#!/bin/sh\nif [ "$1" = "-l" ]; then cat "$TEST_CRONTAB"; else cat > "$TEST_CRONTAB"; fi\n', { mode: 0o755 });
  writeFileSync(join(fakeBin, 'npm'), '#!/bin/sh\n[ "$*" = "ci --omit=dev --ignore-scripts --no-audit --no-fund" ] || exit 1\nln -s "$TEST_NODE_MODULES" node_modules\n', { mode: 0o755 });
  const env = { ...process.env, TEST_NODE_MODULES: join(root, 'node_modules'), HOME: home, MY_DAILY_HOME: join(home, '.my-daily'), MY_DAILY_DB: join(home, 'data', 'tasks.sqlite'), PORT: String(port), PATH: `${fakeBin}:${process.env.PATH}`, TEST_CRONTAB: cronfile };
  const launcher = join(home, '.local/bin/mydaily');
  const cli = (...args) => exec(launcher, args, { env, timeout: 20000 });
  const state = () => JSON.parse(readFileSync(join(home, '.my-daily/process.json'), 'utf8'));
  const request = (path, options) => fetch(`http://127.0.0.1:${port}${path}`, options);
  try {
    await exec('bash', ['scripts/install-runtime.sh'], { cwd: source, env, timeout: 25000 });
    expect((await cli('status')).stdout).toContain('is running');
    const initial = state();
    const html = await request('/'); expect(html.status).toBe(200); expect(await html.text()).toContain('id="root"');
    expect((await request('/server/database.js')).status).toBe(404);
    expect((await request('/.env')).status).toBe(404);
    const item = { id: 'persistent', title: 'Service task', description: '', dueDate: '', priority: 2, status: 'not-started', schedule: null };
    expect((await request('/api/tasks', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tasks: [item], revision: 0 }) })).status).toBe(200);
    // Cron's ensure is idempotent, even with concurrent invocations.
    await Promise.all([cli('ensure'), cli('ensure')]); expect(state()).toEqual(initial);
    process.kill(initial.pid, 'SIGKILL');
    for (let i = 0; i < 50; i++) { try { await request('/api/health'); await new Promise(r => setTimeout(r, 50)); } catch { break; } }
    await cli('ensure'); expect(state().pid).not.toBe(initial.pid);
    expect((await (await request('/api/tasks')).json()).tasks).toEqual([item]);
    await cli('stop');
    await cli('ensure'); expect(existsSync(join(home, '.my-daily/process.json'))).toBe(false);
    await expect(cli('status')).rejects.toThrow();
    await cli('start');
    // Reinstallation upgrades files and preserves both data and existing cron jobs.
    await exec('bash', ['scripts/install-runtime.sh'], { cwd: source, env, timeout: 25000 });
    expect((await (await request('/api/tasks')).json()).tasks).toEqual([item]);
    const cron = readFileSync(cronfile, 'utf8');
    expect(cron).toContain('0 1 * * * true');
    expect(cron.match(/# MY DAILY background service/g)).toHaveLength(2);
    // Use a real shell to check quote-safe cron commands, including spaces and apostrophes.
    const ensure = cron.split('\n').find(line => line.startsWith('* * * * * ')).slice(10).split(' # MY DAILY')[0];
    await exec('sh', ['-c', ensure], { env, timeout: 15000 });
    await cli('uninstall');
    expect(readFileSync(cronfile, 'utf8')).toContain('0 1 * * * true');
    expect(readFileSync(cronfile, 'utf8')).not.toContain('MY DAILY');
    expect(existsSync(env.MY_DAILY_DB)).toBe(true);
  } finally {
    if (existsSync(launcher)) await cli('stop').catch(() => {});
    rmSync(home, { recursive: true, force: true });
  }
}, 90000);

test.each(['test-workspace', 'workspace-test-workspace'])('workspace client accepts %s and opens a loopback-only SSH tunnel', async name => {
  const home = mkdtempSync(join(tmpdir(), 'mydaily-client-'));
  const bin = join(home, 'bin'); mkdirSync(bin);
  const calls = join(home, 'calls');
  const localPort = await freePort();
  writeFileSync(join(bin, 'ssh'), `#!${process.execPath}
const fs = require('node:fs');
fs.appendFileSync(process.env.TEST_CALLS, JSON.stringify(process.argv.slice(2))+'\\n');
if(process.argv.includes('-N')) {
  const server = require('node:http').createServer((req,res)=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify({app:'my-daily'}));});
  server.listen(Number(process.env.TEST_LOCAL_PORT),'127.0.0.1');
  setTimeout(()=>server.close(),1800);
} else console.log('MY DAILY is running remotely');
`, { mode: 0o755 });
  writeFileSync(join(bin, 'xdg-open'), '#!/bin/sh\nprintf "%s" "$1" > "$TEST_OPEN"\n', { mode: 0o755 });
  const env = { ...process.env, HOME: home, MY_DAILY_HOME: join(home, '.my-daily'), PATH: `${bin}:${process.env.PATH}`, TEST_CALLS: calls, TEST_OPEN: join(home, 'opened'), TEST_LOCAL_PORT: String(localPort) };
  const cli = (...args) => exec(process.execPath, [join(root, 'cli/mydaily.mjs'), ...args], { env, timeout: 10000 });
  try {
    await cli('_remote', name, '3000', String(localPort));
    expect((await cli('status')).stdout).toContain('running remotely');
    expect((await cli()).stdout).toContain(`http://localhost:${localPort}`);
    const commands = readFileSync(calls, 'utf8').trim().split('\n').map(line => JSON.parse(line));
    expect(commands[0]).toContain('workspace-test-workspace');
    expect(commands[0].at(-1)).toContain("'status'");
    expect(commands[1].at(-1)).toContain("'start'");
    expect(commands[2]).toContain(`127.0.0.1:${localPort}:127.0.0.1:3000`);
    expect(commands[2]).toContain('ExitOnForwardFailure=yes');
    expect(readFileSync(env.TEST_OPEN, 'utf8')).toBe(`http://localhost:${localPort}`);
  } finally { rmSync(home, { recursive: true, force: true }); }
}, 15000);

test.each(['test-workspace', 'workspace-test-workspace'])('installer checks the canonical SSH target for %s before building', async name => {
  const home = mkdtempSync(join(tmpdir(), 'mydaily-install-host-'));
  const bin = join(home, 'bin'); mkdirSync(bin);
  const argsFile = join(home, 'ssh-args'); const npmFile = join(home, 'npm-called');
  writeFileSync(join(bin, 'ssh'), '#!/bin/sh\nprintf "%s\\n" "$@" > "$TEST_SSH_ARGS"\nexit 1\n', { mode: 0o755 });
  writeFileSync(join(bin, 'npm'), '#!/bin/sh\ntouch "$TEST_NPM_FILE"\nexit 99\n', { mode: 0o755 });
  const env = { ...process.env, HOME: home, PATH: `${bin}:${process.env.PATH}`, TEST_SSH_ARGS: argsFile, TEST_NPM_FILE: npmFile };
  try {
    const failure = await exec('bash', ['install.sh', '--workspace', name], { cwd: root, env }).catch(error => error);
    expect(failure.code).toBe(1);
    expect(failure.stderr).toContain('Cannot connect to workspace-test-workspace');
    const args = readFileSync(argsFile, 'utf8');
    expect(args.split('\n')).toContain('workspace-test-workspace');
    expect(args).not.toContain('workspace-workspace-');
    expect(existsSync(npmFile)).toBe(false);
  } finally { rmSync(home, { recursive: true, force: true }); }
});
