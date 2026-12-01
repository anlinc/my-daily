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

### One-time setup from your Mac

Install Node.js on both your Mac and the workspace. The workspace must be running, have cron running, and be reachable over SSH.

Run this **only on your Mac**, from your Mac's repository checkout:

```sh
./install.sh --workspace <name>
```

This single command installs and starts the app on the workspace **and** installs the `mydaily` launcher on your Mac. **You do not need to run `./install.sh` separately on the workspace.** Stop any existing server on workspace port 3000 before installing.

Replace `<name>` with your workspace name or its full SSH alias. For example, both `anlin-chen` and `workspace-anlin-chen` are accepted.

If the installer reports that `~/.local/bin` is missing from your Mac's PATH, add this line to `~/.zshrc` or `~/.bashrc` and open a new terminal:

```sh
export PATH="$HOME/.local/bin:$PATH"
```

### Open the app

After installation, run this on your Mac from any directory:

```sh
mydaily
```

It opens the workspace app in your local browser. A macOS background agent manages the SSH connection, starts at login, and reconnects automatically after sleep or network changes. You can close the terminal. After waking your Mac, allow a little time for the connection to recover, then refresh the browser if needed.

When upgrading from the old launcher, close its existing tunnel with **Ctrl+C**, then rerun `./install.sh --workspace <name>` on your Mac once to install the background agent.

If port 3000 is busy on your Mac, choose another local port during installation:

```sh
MY_DAILY_LOCAL_PORT=3001 ./install.sh --workspace <name>
```

Your browser cannot connect while your Mac is asleep or offline. Automatic reconnection requires network access and working SSH authentication; if credentials expire, renew them as usual.

The workspace app continues running when your laptop is off or SSH disconnects. The workspace itself must stay running; the app cannot run while it is paused or stopped.

For a workspace-only installation where you manage browser access yourself, you can instead run `./install.sh` directly on the workspace.

### Manage the service

Run these on the workspace, or through the installed Mac launcher:

```sh
mydaily status
mydaily logs
mydaily restart
mydaily stop     # Disables recovery until you start it again
mydaily start
```

To manage only the background connection on your Mac:

```sh
mydaily disconnect  # Stops the connection; leaves the workspace app running
mydaily             # Reconnects and opens the app
mydaily tunnel-logs # Shows connection errors
```

`mydaily uninstall` on your Mac removes its launcher connection configuration and background agent. The workspace service and task data remain.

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

The app automatically creates or opens `~/.my-daily/tasks.sqlite` on the computer running the server. Updates preserve existing tasks.

Tasks in Done or Won’t Do for more than seven days are automatically deleted at device-local midnight (or on startup if a check was missed). Reopening a task resets its timer. Existing completed tasks start their timer when this feature first runs.

Before deleting a workspace, copy this file and its adjacent `.backups` directory somewhere durable.

To use a different database file, set its absolute path when starting locally or installing the workspace service:

```sh
MY_DAILY_DB=/absolute/path/to/tasks.sqlite npm start
# Or, on the workspace:
MY_DAILY_DB=/absolute/path/to/tasks.sqlite ./install.sh
```

The workspace installation remembers this setting. For local runs, use the same setting each time.
