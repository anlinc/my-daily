# MY DAILY

A React task planner with a pastel pink and rose palette, browser-local storage, and a Vite development server.

## Start

Install [Node.js](https://nodejs.org/) 22.12 or newer (Node 20.19+ is also supported). Install dependencies once from this repository:

```sh
npm ci
```

Then start the app:

```sh
npm start
```

Open **http://localhost:3000**. Stop the server with **Ctrl+C**. Keep the same browser profile and URL to retain existing tasks. To use another port, run `PORT=3001 npm start`.

## Use

- **New task** creates a task with a title, optional description and due date, and priority: **P0 urgent**, **P1 high**, **P2 normal**, **P3 low**.
- Tasks are grouped into **Not started**, **In progress**, **Done**, and **Won’t do**, sorted by priority within each group. Click a status header to expand or collapse it. Done and Won’t do start collapsed; counts remain visible.
- Drag a task into **All day**, **Morning**, **Afternoon**, or **Evening** to schedule it for today. Drag between periods to move it. Scheduled tasks move out of the Tasks view and into My Day.
- Tasks contains work not scheduled for today. Each task can occupy one period today. All day appears beside the three day periods on wider layouts. Use **×** on a scheduled card to remove it from My Day without deleting the task or changing its status. Dragging a scheduled card onto Tasks or the folder tab has no effect.
- Scheduled cards have a **Status** dropdown that updates the task’s status group in Tasks and the completion count in My Day. The new status is used when the task returns to Tasks.
- Cards show the title, priority, and due date. Click a task’s title to read its description or edit its details, status, or schedule, or to **delete** it. You can also change status by dragging a card from the Tasks pane into another status group. Deletion removes it from both panes immediately.
- Use the chevron in the Tasks header to collapse it into a pink folder tab on the right. My Day expands into the available space. Click anywhere on the tab to expand Tasks from the right, backed by the pink folder.
- **Clear all** in the Tasks header deletes every task and clears My Day after you confirm in the browser’s confirmation window. Cancel leaves everything unchanged. The button is disabled when there are no tasks.
- The progress bar counts scheduled tasks marked **Done**. My Day starts fresh on the next local calendar day; tasks remain in their status groups. Dates use your browser’s local timezone.

## Storage

Tasks save automatically in this browser’s `localStorage` and synchronize across tabs on the same origin. There is no backend database or cloud sync. Use the same browser profile and port to return to your tasks; another browser, profile, or port has separate storage. Clearing site data deletes saved tasks. Private browsing may discard them when closed. Browser storage errors are shown in the app.

The server listens on your computer’s loopback interface only. All assets are local; the running app makes no external requests.

## Verify

```sh
npm test
```

Uses Vitest and React Testing Library to exercise task validation, React forms, Markdown previews, calendar lifecycle, drag-and-drop, sidebar controls, storage synchronization, and write failures.

Build and serve the production bundle:

```sh
npm run build
npm run preview
```

The preview also uses port 3000. Stop the development server before running it.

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
- `src/hooks/` handles local storage, local dates, and drag-and-drop state.
- `src/model.js` validates and updates task data; the existing `my-daily.tasks.v1` storage format is unchanged.
- `src/styles.css` contains the shared theme and responsive layout.
- `public/fonts/` contains the self-hosted logo font and license.
