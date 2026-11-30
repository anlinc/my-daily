# MY DAILY

## Requirements

- [Node.js 24 LTS](https://nodejs.org/en/download) and Git. Node.js 22.13+ also works.
- SQLite is bundled with Node.js; no separate database installation is needed.

Clone the repository:

```sh
git clone https://github.com/anlinc/my-daily.git
cd my-daily
```

Choose one of the following ways to run the app.

## Run locally

On macOS or Linux:

```sh
npm ci
npm start
```

Open [http://localhost:3000](http://localhost:3000). Keep the terminal open; press **Ctrl+C** to stop.

To use another port:

```sh
PORT=3001 npm start
```

## Run in the background on a workspace

On a running Linux workspace with Node.js installed and cron running:

```sh
./install.sh
```

The installer starts the app on port 3000 and enables automatic recovery after crashes and workspace restarts. Stop any existing server on that port before installing.

If the installer reports that `~/.local/bin` is missing from your PATH, add this line to your shell configuration (`~/.zshrc` or `~/.bashrc`) and open a new terminal:

```sh
export PATH="$HOME/.local/bin:$PATH"
```

### Open it from your Mac

With Node.js installed on both machines, run the following from your Mac's checkout:

```sh
./install.sh --workspace <name>
mydaily
```

Replace `<name>` with your workspace name. Your SSH configuration must already support `ssh workspace-<name>`, and cron must be running on the workspace. This command installs the workspace service and the Mac launcher; you do not need to install them separately.

`mydaily` opens the app in your browser through an SSH tunnel. Leave that terminal open while browsing. **Ctrl+C** closes the tunnel; the workspace app keeps running. Run `mydaily` again to reconnect.

If port 3000 is busy on your Mac, choose another local port during installation:

```sh
MY_DAILY_LOCAL_PORT=3001 ./install.sh --workspace <name>
```

The workspace app continues running when your laptop is off or SSH disconnects. The workspace itself must stay running; the app cannot run while it is paused or stopped.

### Manage the service

Run these on the workspace, or through the installed Mac launcher:

```sh
mydaily status
mydaily logs
mydaily restart
mydaily stop     # Disables recovery until you start it again
mydaily start
```

## Update

In your checkout, pull the latest changes:

```sh
git pull
```

Then repeat the command for your setup:

- Local: stop the app, run `npm ci`, then `npm start`.
- Workspace: run `./install.sh` on the workspace.
- Mac launcher: run `./install.sh --workspace <name>` on your Mac.

Refresh the browser after updating.

## Task storage

The app automatically creates or opens `~/.my-daily/tasks.sqlite` on the computer running the server. Updates preserve existing tasks. Before deleting a workspace, copy this file and its adjacent `.backups` directory somewhere durable.

To use a different database file, set its absolute path when starting locally or installing the workspace service:

```sh
MY_DAILY_DB=/absolute/path/to/tasks.sqlite npm start
# Or, on the workspace:
MY_DAILY_DB=/absolute/path/to/tasks.sqlite ./install.sh
```

The workspace installation remembers this setting. For local runs, use the same setting each time.
