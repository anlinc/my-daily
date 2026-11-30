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

## Use

- **New task** creates a task with a title, optional description and due date, and priority: **P0 urgent**, **P1 high**, **P2 normal**, **P3 low**.
- Tasks are grouped into **Not started**, **In progress**, **Done**, and **Won’t do**, sorted by priority within each group. Click a status header to expand or collapse it. Done and Won’t do start collapsed; counts remain visible.
- Drag a task into **All day**, **Morning**, **Afternoon**, or **Evening** to schedule it for today. Drag between periods to move it. Scheduled tasks move out of the Tasks view and into My Day.
- Tasks contains work not scheduled for today. Each task can occupy one period today. All day appears beside the three day periods on wider layouts. Use **×** on a scheduled card to remove it from My Day without deleting the task or changing its status. Dragging a scheduled card onto Tasks or the folder tab has no effect.
- Scheduled cards have a **Status** dropdown that updates the task’s status group in Tasks and the completion count in My Day. The new status is used when the task returns to Tasks.
- Add optional **GitHub**, **Confluence**, and **Codex** links in the task editor. Each saved link appears as a clickable icon on the task card in either pane and opens in a new tab (or the Codex app for `codex://` links). Clear a link field and save to remove its icon. Links accept full HTTP/HTTPS URLs; Codex also accepts `codex://` app links.
- Cards show the title, priority, and due date. Click a task’s title to read its description or edit its details, status, or schedule, or to **delete** it. You can also change status by dragging a card from the Tasks pane into another status group. Deletion removes it from both panes immediately.
- Use the chevron in the Tasks header to collapse it into a pink folder tab on the right. My Day expands into the available space. Click anywhere on the tab to expand Tasks from the right, backed by the pink folder.
- **Clear all** in the Tasks header deletes every task and clears My Day after you confirm in the browser’s confirmation window. Cancel leaves everything unchanged. The button is disabled when there are no tasks.
- The progress bar counts scheduled tasks marked **Done**. My Day starts fresh on the next local calendar day; tasks remain in their status groups. Dates use your browser’s local timezone.

## Storage

Tasks and schedules save automatically to **`~/.my-daily/tasks.sqlite`** on the computer running `npm start`. The app opens that same file every time it starts. It works independently of browser profiles, ports, restarts, and cleared site data. Keep the server running while using the app; a failed save is shown in the UI. Other tabs refresh within about three seconds or when focused. Conflicting edits are rejected and the latest tasks are loaded so you can retry.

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

Build and serve the production bundle:

```sh
npm run build
npm run preview
```

The preview includes the same SQLite API and also uses port 3000. Stop the development server before running it.

## Font

The logo uses [Cherry Bomb One](https://fonts.google.com/specimen/Cherry+Bomb+One), bundled locally with the characters used in MY DAILY. Its SIL Open Font License is included in `public/fonts/OFL-CherryBombOne.txt`.

## Markdown descriptions

Descriptions accept Markdown. In the task editor, use **Markdown** to edit the source and **Preview** to see headings, bold/italic text, links, lists, checklists, quotes, tables, and code blocks. Changes are saved with **Save changes** or **Create task**. The original Markdown is stored as the description.

Preview uses locally bundled [Marked](https://marked.js.org/) and [DOMPurify](https://github.com/cure53/DOMPurify). Scripts, embedded content, and images are excluded from rendered descriptions. Both are npm dependencies bundled by Vite; their versions are pinned in `package-lock.json`.

## Calendar picker

The due-date field uses a locally bundled [Flatpickr](https://flatpickr.js.org/) calendar styled to match the app. Click a day to select it, use **Today** for the current local date, or **Clear** to remove a due date. Stored due dates remain `YYYY-MM-DD`. Flatpickr is an npm dependency bundled by Vite.

## Source layout

- `src/App.jsx` coordinates the panels, editor, and task actions.
- `src/components/` contains React components for cards, panels, the editor, calendar, and Markdown.
- `src/hooks/` handles the task API, browser migration, local dates, and drag-and-drop state.
- `server/` contains SQLite storage, backups, and the local HTTP API.
- `src/model.js` validates and updates task data; the task format is unchanged, and legacy `my-daily.tasks.v1` browser data is migrated automatically.
- `src/styles.css` contains the shared theme and responsive layout.
- `public/fonts/` contains the self-hosted logo font and license.
