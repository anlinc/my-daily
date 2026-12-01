// @vitest-environment node
import { afterEach, expect, test } from 'vitest';
import { mkdtempSync, readFileSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backgroundTunnel } from '../cli/tunnel.mjs';

const folders = [];
afterEach(() => { for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true }); });
function fixture() {
  const userHome = mkdtempSync(join(tmpdir(), "mydaily mac '& "));
  folders.push(userHome);
  const calls = [];
  const state = { loaded: false, disabled: false, failBootstrap: false };
  const stateHome = join(userHome, '.my-daily');
  const options = {
    userHome, stateHome, uid: 501, path: '/opt/homebrew/bin:/path with spaces & symbols:/usr/bin:/bin',
    execute(binary, args, extra) {
      calls.push({ binary, args, input: extra.input });
      if (binary === '/usr/bin/plutil') return { status: 0, stdout: '<!-- native plutil output -->' };
      switch (args[0]) {
        case 'print': return { status: state.loaded ? 0 : 113 };
        case 'enable': state.disabled = false; break;
        case 'disable': state.disabled = true; break;
        case 'bootout': state.loaded = false; break;
        case 'bootstrap':
          if (state.failBootstrap) return { status: 5, stderr: 'Bootstrap failed' };
          state.loaded = true;
      }
      return { status: 0, stdout: '' };
    },
  };
  const settings = { host: 'workspace-test', port: 3000, localPort: 3001 };
  return { options, settings, state, calls, stateHome,
    plist: join(userHome, 'Library/LaunchAgents/com.anlinc.mydaily.tunnel.plist'),
    tunnel: backgroundTunnel(settings, options),
  };
}

test('Mac connection persists across logins, retries dead SSH sessions and keeps forwarding private', () => {
  const f = fixture();
  f.tunnel.ensure();
  const definition = JSON.parse(f.calls.find(call => call.binary === '/usr/bin/plutil').input);
  expect(definition).toMatchObject({ RunAtLoad: true, KeepAlive: true, ThrottleInterval: 10 });
  expect(definition.ProgramArguments).toContain('127.0.0.1:3001:127.0.0.1:3000');
  expect(definition.ProgramArguments).toContain('ServerAliveInterval=15');
  expect(definition.ProgramArguments).toContain('ServerAliveCountMax=2');
  expect(definition.ProgramArguments).toContain('ExitOnForwardFailure=yes');
  expect(definition.ProgramArguments).toContain('ControlPath=none');
  expect(definition.ProgramArguments.at(-1)).toBe('workspace-test');
  expect(definition.EnvironmentVariables.PATH).toBe(f.options.path);
  expect(definition.StandardErrorPath).toBe(join(f.stateHome, 'tunnel.log'));
  expect(readFileSync(f.plist, 'utf8')).toBe('<!-- native plutil output -->');
  f.tunnel.ensure();
  expect(f.calls.filter(call => call.args[0] === 'bootstrap')).toHaveLength(1);
  f.state.loaded = false; // Missing agent after logout/reboot is installed again if needed.
  f.tunnel.ensure();
  expect(f.state.loaded).toBe(true);
  expect(f.calls.filter(call => call.args[0] === 'bootstrap')).toHaveLength(2);
});

test('disconnect persists until explicitly reconnected; uninstall preserves workspace settings and data', () => {
  const f = fixture();
  f.tunnel.ensure();
  for (const file of ['remote.json', 'tasks.sqlite']) writeFileSync(join(f.stateHome, file), 'preserve');
  f.tunnel.disconnect();
  expect(f.state).toMatchObject({ disabled: true, loaded: false });
  f.tunnel.ensure();
  expect(f.state).toMatchObject({ disabled: false, loaded: true });
  f.tunnel.uninstall();
  expect(f.state).toMatchObject({ disabled: true, loaded: false });
  expect(existsSync(f.plist)).toBe(false);
  expect(existsSync(join(f.stateHome, 'tunnel-definition.json'))).toBe(false);
  for (const file of ['remote.json', 'tasks.sqlite']) expect(readFileSync(join(f.stateHome, file), 'utf8')).toBe('preserve');
});

test('changing workspace or ports replaces the existing agent instead of keeping a stale tunnel', () => {
  const f = fixture();
  f.tunnel.ensure();
  backgroundTunnel({ host: 'workspace-other', port: 4000, localPort: 4001 }, f.options).ensure();
  const stops = f.calls.filter(call => call.args[0] === 'bootout');
  expect(stops).toHaveLength(1);
  const definitions = f.calls.filter(call => call.binary === '/usr/bin/plutil').map(call => JSON.parse(call.input));
  expect(definitions.at(-1).ProgramArguments.slice(-2)).toEqual(['127.0.0.1:4001:127.0.0.1:4000', 'workspace-other']);
});

test('failed startup surfaces the launchd error and remains retryable', () => {
  const f = fixture();
  f.state.failBootstrap = true;
  expect(() => f.tunnel.ensure()).toThrow('Bootstrap failed');
  expect(existsSync(join(f.stateHome, 'tunnel-definition.json'))).toBe(false);
  f.state.failBootstrap = false;
  f.tunnel.ensure();
  expect(f.state.loaded).toBe(true);
});
