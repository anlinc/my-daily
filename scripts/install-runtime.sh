#!/usr/bin/env bash
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
if [[ "$(uname -s)" != Linux ]]; then
  echo 'Install the background service on your Linux workspace. From your Mac, use ./install.sh --workspace <name>.' >&2
  exit 1
fi
node_bin="$(command -v node)" || { echo 'Install Node.js 24 LTS on the workspace, then rerun the installer.' >&2; exit 1; }
"$node_bin" -e 'const [major,minor]=process.versions.node.split(".").map(Number);if(major<22||(major===22&&minor<13)){console.error("MY DAILY needs Node.js 22.13+ (24 LTS recommended).");process.exit(1)}'
command -v crontab >/dev/null || { echo 'Install and start cron on the workspace, then rerun the installer.' >&2; exit 1; }
target="$HOME/.local/share/mydaily"
state="${MY_DAILY_HOME:-$HOME/.my-daily}"
mkdir -p "$HOME/.local/share" "$HOME/.local/bin"
stage="$(mktemp -d "$HOME/.local/share/.mydaily-install.XXXXXX")"
trap 'rm -rf "$stage"' EXIT
cp -R "$here/dist" "$here/server" "$here/cli" "$stage/"
mkdir -p "$stage/src"
cp "$here/src/model.js" "$here/src/dates.js" "$stage/src/"
cp "$here/package.json" "$here/package-lock.json" "$stage/"
# Resolve pinned runtime dependencies before touching the running installation.
(cd "$stage" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund)
if [[ -f "$target/cli/mydaily.mjs" && -f "$state/service.json" && ! -f "$state/remote.json" ]]; then
  "$node_bin" "$target/cli/mydaily.mjs" stop --quiet
fi
if [[ -e "$target" ]]; then mv "$target" "$stage/previous"; fi
# The stage is on the same filesystem as the installation.
mv "$stage" "$target.new.$$"
if ! mv "$target.new.$$" "$target"; then
  echo 'Could not activate installation. Previous files remain in the staging directory.' >&2
  exit 1
fi
stage="$target/previous"
"$node_bin" --input-type=module - "$node_bin" "$target/cli/mydaily.mjs" "$HOME/.local/bin/mydaily" <<'NODE'
import { writeFileSync } from 'node:fs';
const [node, script, launcher] = process.argv.slice(2);
const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
writeFileSync(launcher, `#!/bin/sh\nexec ${quote(node)} ${quote(script)} "$@"\n`, { mode: 0o755 });
NODE
"$node_bin" "$target/cli/mydaily.mjs" _configure
"$node_bin" "$target/cli/mydaily.mjs" start
printf 'Installed %s\n' "$HOME/.local/bin/mydaily"
case ":$PATH:" in
  *":$HOME/.local/bin:"*) ;;
  *) printf 'Add this to your shell configuration, then open a new terminal:\n  export PATH="$HOME/.local/bin:$PATH"\n' ;;
esac
