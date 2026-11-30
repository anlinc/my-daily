# MY DAILY

A local task planner with a pastel pink and rose palette. No dependencies, accounts, or build step.

## Start

Install [Node.js](https://nodejs.org/) 20 or newer, then run from this repository:

```sh
npm start
```

Open **http://localhost:3000**. Stop the server with **Ctrl+C**. No `npm install` is needed. To use another port, run `PORT=3001 npm start`.

## Use

- **New task** creates a task with a title, optional description and due date, and priority: **P0 urgent**, **P1 high**, **P2 normal**, **P3 low**.
- Tasks are grouped into **Not started**, **In progress**, **Done**, and **Won’t do**, sorted by priority within each group. Click a status header to expand or collapse it. Done and Won’t do start collapsed; counts remain visible.
- Drag a task into **Morning**, **Afternoon**, or **Evening** to schedule it for today. Drag between periods to move it. You can also use a task’s **Schedule** menu, including on touch screens or with a keyboard.
- Tasks stay in the Tasks pane when scheduled. Each task can occupy one period today. Drag a scheduled card back anywhere in the **Tasks** pane to remove it from My Day without deleting the task or changing its status. You can also use **×** on a scheduled card, or select **＋ Schedule**.
- Cards show the title, priority, and due date. Click a task’s title to read its description or edit its details, status, or schedule, or to **delete** it. You can also change status by dragging a card from the Tasks pane into another status group. Deletion removes it from both panes immediately.
- **Clear all** in the Tasks header deletes every task and clears My Day after you confirm in the browser’s confirmation window. Cancel leaves everything unchanged. The button is disabled when there are no tasks.
- The progress bar counts scheduled tasks marked **Done**. My Day starts fresh on the next local calendar day; tasks remain in their status groups. Dates use your browser’s local timezone.

## Storage

Tasks save automatically in this browser’s `localStorage` and synchronize across tabs on the same origin. There is no backend database or cloud sync. Use the same browser profile and port to return to your tasks; another browser, profile, or port has separate storage. Clearing site data deletes saved tasks. Private browsing may discard them when closed. Browser storage errors are shown in the app.

The server listens on your computer’s loopback interface only. All assets are local; the running app makes no external requests.

## Verify

```sh
npm test
```

Uses Node’s built-in test runner to check task validation, scheduling, status updates, deletion, and storage round trips.

## Font

The logo uses [Cherry Bomb One](https://fonts.google.com/specimen/Cherry+Bomb+One), bundled locally with the characters used in MY DAILY. Its SIL Open Font License is included in `fonts/OFL-CherryBombOne.txt`.
