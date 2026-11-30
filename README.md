# MY DAILY

A React task planner with a pastel pink and rose palette, SQLite storage on disk, and a Vite development server.

## Start

Install [Node.js 24 LTS](https://nodejs.org/en/download) using the installer for your computer (Node 22.13+ also works). SQLite is included with Node: **no separate SQLite installation, database server, or service is required**. If you use nvm, run `nvm install` in this repository.

Install dependencies once from this repository:

```sh
npm ci
```

Then start the app:

```sh
npm start
```

Open **http://localhost:3000**. Stop the server with **Ctrl+C**. Startup creates the database if needed, or opens the existing file and loads your tasks. You can switch browsers or clear browser data without losing saved tasks. To use another port, run `PORT=3001 npm start`.

## Run continuously on a workspace

Install on a running Linux workspace with Node.js 24 LTS and a running cron daemon:

```sh
./install.sh
```

This installs dependencies, builds the React app, copies the production runtime to `~/.local/share/mydaily`, creates `~/.local/bin/mydaily`, and immediately starts a detached background server on port 3000. If `~/.local/bin` is not on your PATH, add this line to your shell configuration and open a new terminal:

```sh
export PATH="$HOME/.local/bin:$PATH"
```

The service continues after you disconnect SSH or shut down your laptop. Two marked entries in your user crontab start it at workspace boot and check it every minute. If the process crashes, cron restarts it within about a minute. Existing cron jobs are preserved. This works in container workspaces without systemd. Cron must be running; on a different machine, install and enable its cron service first.

The service serves the built application directly with Node; it does not run the Vite development server or need a separate SQLite service. Existing tasks at `~/.my-daily/tasks.sqlite` are used automatically. Service settings are saved in `~/.my-daily/service.json`; logs are in `~/.my-daily/service.log` (rotated at startup after 2 MB, retaining one previous file).

```sh
mydaily           # Start if needed and open the browser (when a browser is available)
mydaily status
mydaily logs      # Last 100 lines
mydaily restart
mydaily stop      # Stop and disable automatic recovery until mydaily start
mydaily start
mydaily uninstall # Remove cron recovery and stop the service; keep tasks and backups
```

To update the installed application, pull this repository and rerun `./install.sh`. The running service uses a copy of the built app, so edits to your checkout take effect after reinstalling. Reinstallation preserves tasks and backups. Stop any old `npm start` server on port 3000 before installing; the installer will not kill an unrelated server. For a different port or database, set them during installation:

```sh
PORT=3001 MY_DAILY_DB=/absolute/path/to/tasks.sqlite ./install.sh
```

These settings are remembered for later starts and upgrades. `npm start` remains available for development; it must use a different port while the installed service is running.

### Open the workspace app from your Mac

On your Mac, with Node.js 24 LTS installed, clone this repository and run:

```sh
git clone https://github.com/anlinc/my-daily.git
cd my-daily
./install.sh --workspace <name>
```

This uses your existing `workspace-<name>` SSH configuration, installs the service on that workspace, and installs a local `mydaily` client. The workspace must have Node.js 22.13+ and a running cron daemon; SSH access must already work. With `~/.local/bin` on PATH, run from any directory:

```sh
mydaily
```

It starts the workspace service if needed, opens an SSH tunnel bound only to your Mac's loopback interface, and opens the app in your browser. Leave that terminal open while browsing. Ctrl+C or shutting down the laptop closes only the tunnel; the workspace service keeps running. Reconnect by running `mydaily` again. `mydaily status`, `logs`, `start`, `stop`, and `restart` operate on the workspace. On the Mac, `mydaily uninstall` removes only the saved workspace connection; uninstall the service on the workspace itself.

If the local port is busy, choose another when setting up the client:

```sh
MY_DAILY_LOCAL_PORT=3001 ./install.sh --workspace <name>
```

The API remains loopback-only on the workspace and is reached through authenticated SSH; no public endpoint is created. Browser-only tasks on your Mac can migrate into the workspace database when you first open the tunnel using the original browser profile and localhost port.

**Workspace availability:** this service cannot run while the workspace is paused, suspended, stopped, or deleted. Configure the workspace's own sleep policy if continuous availability is required. The app does not change that policy. Cron recovers the app after the workspace resumes and cron runs again. The database and backups must be on persistent workspace storage; copy backups elsewhere before deleting a workspace.

## Use

- **New task** creates a task with a title, optional description and due date, and priority: **P0 urgent**, **P1 high**, **P2 normal**, **P3 low**.
- Add free-text **Tags** in the task editor using Enter or **Add tag**. Pending text is also included when you save. Remove a tag with its × button. Existing tags are suggested as you type. Tags can contain spaces, punctuation, and Unicode (up to 20 tags per task, 80 characters each); surrounding spaces and duplicate spellings are removed, ignoring case.
- Tasks are grouped first by **Not started**, **In progress**, **Done**, and **Won’t do**, then alphabetically by tag within each status, with **Untagged** last. A task with several tags appears in each matching group, but the panel total counts each task once. Tasks within each tag sort by priority. Status sections and tag groups collapse independently; empty status sections start collapsed, and each tag list scrolls independently. Drop a backlog card on a status heading to change only its status. Drop it on a tag group to add that tag (preserving existing tags) and adopt the parent status. Drop on an Untagged group to clear tags and adopt that status. Collapsed group headers accept drops too. Updates affect every copy of the task.
- Drag a task into **All day**, **Morning**, **Afternoon**, or **Evening** to schedule it for today. Drag between periods to move it. Scheduled tasks move out of the Tasks view and into My Day.
- Tasks contains work not scheduled for today. Each task can occupy one period today. All day appears beside the three day periods on wider layouts. Use **×** on a scheduled card to remove it from My Day without deleting the task or changing its status. Dragging a scheduled card onto Tasks or the folder tab has no effect.
- My Day cards have a **Status** dropdown that updates the task and the completion count. Tasks cards omit the status control because their parent section shows the status; drag between sections or use the task editor to change it. Tags remain unchanged when status changes or a task returns to Tasks.
- Add optional **GitHub**, **Confluence**, and **Codex** links in the task editor. Each saved link appears as a clickable icon on the task card in either pane and opens in a new tab (or the Codex app for `codex://` links). Clear a link field and save to remove its icon. Links accept full HTTP/HTTPS URLs; Codex also accepts `codex://` app links.
- Cards show the title, priority, and due date. Click a task’s title to read its description or edit its details, status, or schedule, or to **delete** it. Existing tasks save automatically after a 600 ms pause, with **Saving…** / **Saved** feedback. **Close**, ×, Escape, and clicking outside the editor flush pending edits before closing; there is no manual Save button. Failed or invalid edits keep the editor open with Retry and Discard unsaved changes options. New tasks still use **Create task**, and Cancel discards a new draft. Deletion removes it from both panes immediately.
- Use the chevron in the Tasks header to collapse it into a pink folder tab on the right. My Day expands into the available space. Click anywhere on the tab to expand Tasks from the right, backed by the pink folder.
- **Clear all** in the Tasks header deletes every task and clears My Day after you confirm in the browser’s confirmation window. Cancel leaves everything unchanged. The button is disabled when there are no tasks.
- The progress bar counts scheduled tasks marked **Done**. My Day starts fresh on the next local calendar day; tasks remain in their tag groups. Dates use your browser’s local timezone.

## Storage

Tasks and schedules save automatically to **`~/.my-daily/tasks.sqlite`** on the computer running `npm start`. The app opens that same file every time it starts. It works independently of browser profiles, ports, restarts, and cleared site data. Keep the server running while using the app; a failed save is shown in the UI. Other tabs refresh within about three seconds or when focused. Conflicting edits are rejected and the latest tasks are loaded. An open editor keeps its draft. If the same task changed or was deleted in another tab, autosave stops rather than overwrite it; discard unsaved changes and reopen the task to edit its latest version.

**Existing tasks migrate automatically:** first open the updated app in the browser profile and URL that contain your old tasks. The app merges browser tasks into SQLite, preserving tasks already in the database with the same ID. It removes the old browser entry only after the server acknowledges migration. Failed migrations leave the browser copy intact and show a message. Migration retries cannot re-import the same deleted tasks.

To choose another database location (including an existing MY DAILY database):

```sh
MY_DAILY_DB=/absolute/path/to/tasks.sqlite npm start
```

Use the same `MY_DAILY_DB` setting on future starts. The app creates missing parent directories and its own tables. An unrelated SQLite file is not a source of MY DAILY tasks.

The app keeps up to seven daily snapshots in `~/.my-daily/tasks.sqlite.backups/` (or `<custom-database-path>.backups/`). It takes a snapshot of nonempty data at startup and before the first change of a day. To restore: stop all app instances, copy a chosen snapshot over the database file, and restart. To make your own backup, stop the app and copy the database file. Database files and snapshots are excluded from Git.

This is local persistence, not cloud sync. If the server runs in a remote workspace, the file is in that workspace. Copy backups somewhere durable before deleting the workspace; losing that computer or its disk also loses unbacked-up tasks. Keep the live database on a local disk.

The server listens on your computer’s loopback interface only. All assets are local; the running app makes no external requests.

## Verify

```sh
npm test
```

Uses Vitest and React Testing Library to exercise task validation, React forms, Markdown previews, calendar lifecycle, drag-and-drop, sidebar controls, database synchronization, migration, and write failures. Server tests also check persistence across restarts, backups, conflict handling, validation, and the HTTP API.

Build and serve the production bundle in the foreground:

```sh
npm run build
npm run serve
```

The production server includes the SQLite API and uses port 3000. Stop any other server on that port first. `npm run preview` also remains available for Vite preview.

## Font

The logo uses [Cherry Bomb One](https://fonts.google.com/specimen/Cherry+Bomb+One), bundled locally with the characters used in MY DAILY. Its SIL Open Font License is included in `public/fonts/OFL-CherryBombOne.txt`.

## Markdown descriptions

Descriptions accept Markdown. In the task editor, use **Markdown** to edit the source and **Preview** to see headings, bold/italic text, links, lists, checklists, quotes, tables, and code blocks. Existing descriptions save automatically as you edit, including while using Preview. New task descriptions save with **Create task**. The original Markdown is stored as the description.

Preview uses locally bundled [Marked](https://marked.js.org/) and [DOMPurify](https://github.com/cure53/DOMPurify). Scripts, embedded content, and images are excluded from rendered descriptions. Both are npm dependencies bundled by Vite; their versions are pinned in `package-lock.json`.

## Calendar picker

The due-date field uses a locally bundled [Flatpickr](https://flatpickr.js.org/) calendar styled to match the app. Click a day to select it, use **Today** for the current local date, or **Clear** to remove a due date. Stored due dates remain `YYYY-MM-DD`. Flatpickr is an npm dependency bundled by Vite.

## Source layout

- `src/App.jsx` coordinates the panels, editor, and task actions.
- `src/components/` contains React components for cards, panels, the editor, calendar, and Markdown.
- `src/hooks/` handles the task API, browser migration, local dates, and drag-and-drop state.
- `server/` contains SQLite storage, backups, the local HTTP API, and the production server.
- `cli/mydaily.mjs` manages the background service, cron recovery, and workspace client.
- `install.sh` and `scripts/install-runtime.sh` build and install the application.
- `src/model.js` validates and updates task data; the task format is unchanged, and legacy `my-daily.tasks.v1` browser data is migrated automatically.
- `src/styles.css` contains the shared theme and responsive layout.
- `public/fonts/` contains the self-hosted logo font and license.
