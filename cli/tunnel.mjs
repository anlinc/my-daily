import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const label = 'com.anlinc.mydaily.tunnel';

// launchd owns the SSH process, including reconnects and startup at Mac login.
export function backgroundTunnel(settings, {
  userHome = homedir(), stateHome = join(userHome, '.my-daily'), uid = process.getuid(),
  path = process.env.PATH, execute = spawnSync,
} = {}) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(settings.host) ||
      ![settings.port, settings.localPort].every(port => Number.isInteger(port) && port > 0 && port < 65536)) {
    throw new Error('Invalid workspace host or tunnel port.');
  }
  const folder = join(userHome, 'Library', 'LaunchAgents');
  const plist = join(folder, `${label}.plist`);
  const saved = join(stateHome, 'tunnel-definition.json');
  const log = join(stateHome, 'tunnel.log');
  const target = `gui/${uid}/${label}`;
  const definition = {
    Label: label,
    ProgramArguments: ['/usr/bin/ssh', '-N', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=20',
      '-o', 'ExitOnForwardFailure=yes', '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=2',
      '-o', 'ControlMaster=no', '-o', 'ControlPath=none', '-o', 'ForwardAgent=no',
      '-L', `127.0.0.1:${settings.localPort}:127.0.0.1:${settings.port}`, settings.host],
    EnvironmentVariables: { PATH: path || '/usr/bin:/bin:/usr/sbin:/sbin' },
    RunAtLoad: true, KeepAlive: true, ThrottleInterval: 10,
    StandardOutPath: log, StandardErrorPath: log,
  };
  function call(binary, args, options = {}) {
    const result = execute(binary, args, { encoding: 'utf8', ...options });
    if (result.error || result.status !== 0) throw new Error(result.error?.message || result.stderr?.trim() || `${binary} failed.`);
    return result.stdout;
  }
  const loaded = () => execute('/bin/launchctl', ['print', target], { encoding: 'utf8' }).status === 0;
  function disconnect() {
    // Disabled survives login; the next mydaily command explicitly enables it again.
    call('/bin/launchctl', ['disable', target]);
    if (loaded()) call('/bin/launchctl', ['bootout', target]);
  }
  return {
    log,
    ensure() {
      mkdirSync(folder, { recursive: true, mode: 0o700 });
      mkdirSync(stateHome, { recursive: true, mode: 0o700 });
      const json = JSON.stringify(definition);
      let previous;
      try { previous = readFileSync(saved, 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (previous === json && existsSync(plist) && loaded()) return;
      const xml = call('/usr/bin/plutil', ['-convert', 'xml1', '-o', '-', '-'], { input: json });
      const temporary = `${plist}.${process.pid}.tmp`;
      writeFileSync(temporary, xml, { mode: 0o600 });
      renameSync(temporary, plist);
      if (loaded()) call('/bin/launchctl', ['bootout', target]);
      call('/bin/launchctl', ['enable', target]);
      call('/bin/launchctl', ['bootstrap', `gui/${uid}`, plist]);
      writeFileSync(saved, json, { mode: 0o600 });
    },
    disconnect,
    uninstall() {
      disconnect();
      rmSync(plist, { force: true });
      rmSync(saved, { force: true });
    },
  };
}
