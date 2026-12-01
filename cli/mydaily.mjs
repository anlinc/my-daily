#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync, rmSync, openSync, closeSync, statSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { homedir, platform } from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { backgroundTunnel } from './tunnel.mjs';

const app = fileURLToPath(new URL('../', import.meta.url));
const home = process.env.MY_DAILY_HOME || join(homedir(), '.my-daily');
const configFile = join(home, 'service.json');
const clientFile = join(home, 'remote.json');
const stateFile = join(home, 'process.json');
const logFile = join(home, 'service.log');
const marker = '# MY DAILY background service';
const quiet = process.argv.includes('--quiet');
const command = process.argv[2] || 'open';
const say = text => { if (!quiet) console.log(text); };
function read(path) { try { return JSON.parse(readFileSync(path, 'utf8')); } catch (error) { if (error.code === 'ENOENT') return null; throw new Error(`Cannot read ${path}: ${error.message}`); } }
function write(path, value) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const temp = `${path}.${process.pid}.tmp`;
  writeFileSync(temp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 }); renameSync(temp, path);
}
function shell(value) { return `'${value.replaceAll("'", "'\\''")}'`; }
function run(binary, args, options = {}) {
  const result = spawnSync(binary, args, { encoding: 'utf8', ...options });
  if (result.error || result.status !== 0) throw new Error(result.error?.message || result.stderr?.trim() || `${binary} failed (${result.status}).`);
  return result.stdout;
}
function config() {
  const value = read(configFile);
  if (!value) throw new Error('MY DAILY is not installed. Run ./install.sh in the repository first.');
  return value;
}
const url = settings => `http://127.0.0.1:${settings.port}`;
async function health(settings) {
  try {
    const response = await fetch(`${url(settings)}/api/health`, { signal: AbortSignal.timeout(1000) });
    if (!response.ok) return null;
    const value = await response.json();
    return value.app === 'my-daily' ? value : null;
  } catch { return null; }
}
function alive(pid) { try { process.kill(pid, 0); return true; } catch { return false; } }
// A short-lived CLI lock serializes starts, stops and cron. It never owns the server.
async function locked(fn) {
  mkdirSync(home, { recursive: true, mode: 0o700 });
  const path = join(home, 'service.lock');
  let acquired = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    try { const fd = openSync(path, 'wx', 0o600); writeFileSync(fd, String(process.pid)); closeSync(fd); acquired = true; break; }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      let pid;
      try { pid = Number(readFileSync(path, 'utf8')); } catch { continue; }
      // A fresh empty lock may still be getting its PID written by another process.
      try {
        if (pid ? !alive(pid) : Date.now() - statSync(path).mtimeMs > 10000) { rmSync(path, { force: true }); continue; }
      } catch (failure) { if (failure.code === 'ENOENT') continue; throw failure; }
      await delay(150);
    }
  }
  if (!acquired) throw new Error('Another mydaily command is still running. Try again shortly.');
  try { return await fn(); } finally { rmSync(path, { force: true }); }
}
function cronInstall() {
  const existing = spawnSync('crontab', ['-l'], { encoding: 'utf8' });
  if (existing.error) throw new Error('cron is required for workspace restart recovery. Install and start cron, then rerun ./install.sh.');
  if (existing.status !== 0 && !/no crontab/i.test(existing.stderr)) throw new Error(existing.stderr || 'Cannot read crontab.');
  const launch = `${shell(process.execPath)} ${shell(join(app, 'cli/mydaily.mjs'))} ensure --quiet`;
  if (launch.includes('%') || launch.includes('\n')) throw new Error('The installation path cannot contain % or a newline (cron limitation).');
  const lines = (existing.stdout || '').split('\n').filter(line => !line.endsWith(marker));
  lines.push(`@reboot ${launch} ${marker}`, `* * * * * ${launch} ${marker}`);
  run('crontab', ['-'], { input: lines.filter(Boolean).join('\n') + '\n' });
}
function cronRemove() {
  const result = spawnSync('crontab', ['-l'], { encoding: 'utf8' });
  if (result.status === 0) run('crontab', ['-'], { input: result.stdout.split('\n').filter(line => !line.endsWith(marker)).join('\n') });
}
async function start(ensure = false) {
  return locked(async () => {
    let settings = config();
    if (ensure && !settings.enabled) return;
    if (!ensure && !settings.enabled) { settings.enabled = true; write(configFile, settings); }
    const state = read(stateFile);
    const running = await health(settings);
    if (running) {
      if (!state || running.instance !== state.instance || running.pid !== state.pid) throw new Error(`Another MY DAILY server is using port ${settings.port}. Stop it before starting this installation.`);
      say(`MY DAILY is running at http://localhost:${settings.port}`); return;
    }
    if (state && alive(state.pid)) throw new Error(`MY DAILY process ${state.pid} is running but not responding. Check mydaily logs; it was not started twice.`);
    if (existsSync(logFile) && statSync(logFile).size > 2 * 1024 * 1024) renameSync(logFile, `${logFile}.previous`);
    const log = openSync(logFile, 'a', 0o600);
    const instance = randomUUID();
    const child = spawn(process.execPath, [join(app, 'server/production.js')], {
      cwd: app, detached: true, stdio: ['ignore', log, log],
      env: { ...process.env, PORT: String(settings.port), MY_DAILY_DB: settings.database, MY_DAILY_INSTANCE: instance },
    });
    closeSync(log);
    let failure;
    child.on('error', error => { failure = error; });
    child.unref();
    if (!child.pid) throw new Error('Could not launch Node.js. Check mydaily logs.');
    write(stateFile, { pid: child.pid, instance });
    for (let i = 0; i < 60; i++) {
      const ready = await health(settings);
      if (ready?.instance === instance) { say(`MY DAILY is running at http://localhost:${settings.port}`); return; }
      if (failure || !alive(child.pid)) throw new Error(`MY DAILY could not start. Run mydaily logs. ${failure?.message || ''}`);
      await delay(150);
    }
    throw new Error('MY DAILY did not become ready. Run mydaily logs.');
  });
}
async function stop() {
  await locked(async () => {
    const settings = config(); settings.enabled = false; write(configFile, settings);
    const state = read(stateFile); const running = await health(settings);
    if (running && state && running.instance === state.instance && running.pid === state.pid) {
      process.kill(state.pid, 'SIGTERM');
      for (let i = 0; i < 80 && alive(state.pid); i++) await delay(150);
      if (await health(settings)) throw new Error('MY DAILY has not stopped yet. Check mydaily logs.');
    } else if (state && alive(state.pid)) throw new Error('Cannot verify this process belongs to MY DAILY; it was not killed. Check mydaily logs.');
    rmSync(stateFile, { force: true }); say('MY DAILY stopped. Automatic recovery is disabled until mydaily start.');
  });
}
function openBrowser(address) {
  const binary = platform() === 'darwin' ? 'open' : 'xdg-open';
  const child = spawn(binary, [address], { detached: true, stdio: 'ignore' });
  child.on('error', () => say(`Open ${address} in your browser.`)); child.unref();
}
async function connectInBackground(settings) {
  const tunnel = backgroundTunnel(settings, { stateHome: home });
  tunnel.ensure();
  for (let i = 0; i < 100; i++) {
    if (await health({ port: settings.localPort })) {
      const address = `http://localhost:${settings.localPort}`;
      say(`MY DAILY: ${address}\nThe background connection reconnects automatically. You can close this terminal.`);
      openBrowser(address);
      return;
    }
    await delay(150);
  }
  throw new Error(`The background connection is retrying. Open http://localhost:${settings.localPort} when the network is available. Run mydaily tunnel-logs for details.`);
}
async function remote(settings) {
  const host = settings.host;
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(host)) throw new Error('Invalid workspace SSH host.');
  const remoteCommand = `"$HOME/.local/bin/mydaily" ${shell(command === 'open' ? 'start' : command)}`;
  process.stdout.write(run('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=20', host, remoteCommand]));
  if (command !== 'open') return;
  if (platform() === 'darwin') { await connectInBackground(settings); return; }
  // This tunnel exists only while viewing the app; the workspace server runs independently.
  const child = spawn('ssh', ['-N', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=20', '-o', 'ExitOnForwardFailure=yes', '-o', 'ServerAliveInterval=30', '-L', `127.0.0.1:${settings.localPort}:127.0.0.1:${settings.port}`, host], { stdio: ['ignore', 'ignore', 'pipe'] });
  let failure = ''; let spawnFailure; let interrupted = false;
  child.on('error', error => { spawnFailure = error; });
  child.stderr.on('data', data => { failure += data; });
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (spawnFailure) throw spawnFailure;
    if (child.exitCode !== null) throw new Error(`Could not open the SSH tunnel: ${failure.trim()}`);
    if (await health({ port: settings.localPort })) { ready = true; break; }
    await delay(150);
  }
  if (!ready || child.exitCode !== null) { child.kill('SIGTERM'); throw new Error(`SSH tunnel did not become ready. ${failure.trim()}`); }
  const address = `http://localhost:${settings.localPort}`;
  say(`MY DAILY: ${address}\nKeep this command open while browsing. Ctrl+C closes the tunnel; the workspace app keeps running.`);
  openBrowser(address);
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { interrupted = true; child.kill('SIGTERM'); });
  await new Promise((resolve, reject) => { child.on('error', reject); child.on('exit', code => { if (!interrupted && code !== 0) reject(new Error(failure || 'SSH tunnel disconnected. Run mydaily to reconnect.')); else resolve(); }); });
}

try {
  if (['help', '--help', '-h'].includes(command)) {
    console.log('Usage: mydaily [open|start|stop|restart|status|logs|disconnect|tunnel-logs|uninstall]\nWith no command, start the installed app and open it in your browser.\nInstall with ./install.sh, or ./install.sh --workspace <name> from your Mac.');
  } else if (command === '_connection') {
    console.log(JSON.stringify({ port: config().port }));
  } else if (command === '_configure') {
    const port = Number(process.env.PORT || read(configFile)?.port || 3000);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be between 1 and 65535.');
    const previous = read(configFile);
    write(configFile, { port, database: resolve(process.env.MY_DAILY_DB || previous?.database || join(home, 'tasks.sqlite')), enabled: previous?.enabled ?? true });
    cronInstall();
  } else if (command === '_remote') {
    const name = (process.argv[3] || '').replace(/^workspace-/, ''); const port = Number(process.argv[4] || 3000); const localPort = Number(process.argv[5] || port);
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(name) || ![port, localPort].every(p => Number.isInteger(p) && p > 0 && p < 65536)) throw new Error('Invalid workspace name or port.');
    const settings = { host: `workspace-${name}`, port, localPort };
    write(clientFile, settings);
    if (platform() === 'darwin') backgroundTunnel(settings, { stateHome: home }).ensure();
  } else {
    if (!['open', 'start', 'ensure', 'stop', 'restart', 'status', 'logs', 'disconnect', 'tunnel-logs', 'uninstall'].includes(command)) throw new Error(`Unknown command: ${command}. Run mydaily --help.`);
    const target = read(clientFile);
    if (target) {
      if (command === 'ensure') throw new Error('ensure runs on the workspace only.');
      if (command === 'disconnect' || command === 'tunnel-logs') {
        if (platform() !== 'darwin') throw new Error('Background connections are supported on macOS. Ctrl+C closes a foreground tunnel.');
        const tunnel = backgroundTunnel(target, { stateHome: home });
        if (command === 'disconnect') { tunnel.disconnect(); say('Mac connection stopped. Run mydaily to reconnect. The workspace app keeps running.'); }
        else say(existsSync(tunnel.log) ? readFileSync(tunnel.log, 'utf8').split('\n').slice(-100).join('\n') : 'No connection logs yet.');
      } else if (command === 'uninstall') {
        if (platform() === 'darwin') backgroundTunnel(target, { stateHome: home }).uninstall();
        rmSync(clientFile); say('Removed the workspace connection. The workspace app and tasks are unchanged.');
      }
      else await remote(target);
    } else if (command === 'disconnect' || command === 'tunnel-logs') throw new Error('This command is for a Mac connected to a workspace.');
    else if (command === 'start' || command === 'ensure') await start(command === 'ensure');
    else if (command === 'stop') await stop();
    else if (command === 'restart') { await stop(); await start(); }
    else if (command === 'open') { await start(); openBrowser(`http://localhost:${config().port}`); }
    else if (command === 'status') {
      const settings = config(); const running = await health(settings); const state = read(stateFile);
      if (running && running.instance === state?.instance && running.pid === state.pid) say(`MY DAILY is running at http://localhost:${settings.port} (PID ${running.pid})`);
      else { say(`MY DAILY is not responding. Recovery: ${settings.enabled ? 'enabled (cron checks every minute)' : 'disabled'}.`); process.exitCode = 1; }
      say(`Database: ${settings.database}`);
    } else if (command === 'logs') say(existsSync(logFile) ? readFileSync(logFile, 'utf8').split('\n').slice(-100).join('\n') : 'No logs yet.');
    else if (command === 'uninstall') { await stop(); cronRemove(); rmSync(configFile); say('Background service removed. Task database and backups are preserved.'); }
  }
} catch (error) { console.error(`mydaily: ${error.message}`); process.exitCode = 1; }
