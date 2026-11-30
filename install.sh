#!/usr/bin/env bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
workspace=""
if [[ $# -gt 0 ]]; then
  if [[ $# != 2 || "$1" != --workspace || ! "$2" =~ ^[a-zA-Z0-9][a-zA-Z0-9._-]*$ ]]; then
    echo 'Usage: ./install.sh [--workspace <name>]' >&2; exit 2
  fi
  workspace="${2#workspace-}"
  if [[ ! "$workspace" =~ ^[a-zA-Z0-9][a-zA-Z0-9._-]*$ ]]; then
    echo 'Use a workspace name or its workspace-<name> SSH alias.' >&2; exit 2
  fi
fi
command -v node >/dev/null || { echo 'Install Node.js 24 LTS from https://nodejs.org/en/download, then rerun ./install.sh.' >&2; exit 1; }
node -e 'const [major,minor]=process.versions.node.split(".").map(Number);if(major<22||(major===22&&minor<13)){console.error("Install Node.js 24 LTS, then rerun ./install.sh.");process.exit(1)}'
if [[ -n "$workspace" ]]; then
  command -v ssh >/dev/null || { echo 'ssh is required.' >&2; exit 1; }
  host="workspace-$workspace"
  echo "Checking SSH access to $host..."
  if ! ssh -o BatchMode=yes -o ConnectTimeout=20 "$host" true; then
    echo "Cannot connect to $host. Check the name with workspaces list and verify SSH access before retrying." >&2
    exit 1
  fi
fi
cd "$here"
npm ci
npm run build
if [[ -z "$workspace" ]]; then exec bash "$here/scripts/install-runtime.sh"; fi
# Copy only the production bundle and runtime. No task files or credentials are sent.
tar -czf - dist server cli scripts/install-runtime.sh src/model.js src/dates.js package.json package-lock.json | ssh -o BatchMode=yes -o ConnectTimeout=20 "$host" '
  set -eu
  stage=$(mktemp -d)
  trap '\''rm -rf "$stage"'\'' EXIT
  tar -xzf - -C "$stage"
  bash "$stage/scripts/install-runtime.sh"
'
# Install a Mac-side client without starting a local server or changing its task data.
target="$HOME/.local/share/mydaily-client"
mkdir -p "$target/cli" "$HOME/.local/bin"
cp "$here/cli/mydaily.mjs" "$target/cli/"
node --input-type=module - "$(command -v node)" "$target/cli/mydaily.mjs" "$HOME/.local/bin/mydaily" <<'NODE'
import { writeFileSync } from 'node:fs';
const [node, script, launcher] = process.argv.slice(2);
const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
writeFileSync(launcher, `#!/bin/sh\nexec ${quote(node)} ${quote(script)} "$@"\n`, { mode: 0o755 });
NODE
remote_port="$(ssh -o BatchMode=yes -o ConnectTimeout=20 "$host" '"$HOME/.local/bin/mydaily" _connection' | node -e 'let input="";process.stdin.on("data",chunk=>input+=chunk);process.stdin.on("end",()=>console.log(JSON.parse(input).port))')"
node "$target/cli/mydaily.mjs" _remote "$workspace" "$remote_port" "${MY_DAILY_LOCAL_PORT:-$remote_port}"
echo 'Installed workspace service and local launcher. Run ~/.local/bin/mydaily to open it.'
case ":$PATH:" in
  *":$HOME/.local/bin:"*) ;;
  *) printf 'Add this to your shell configuration, then open a new terminal:\n  export PATH="$HOME/.local/bin:$PATH"\n' ;;
esac
