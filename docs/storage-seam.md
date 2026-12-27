# Storage seam

`StateRepository` (`electron/storage/stateRepository.ts`) is the only app code that touches the database (`scripts/set-ticket-version.mjs` writes `tickets.version` directly). A server-backed store would replace this class. This page lists what callers depend on, so a replacement knows what it has to keep and what it can change. For the tables themselves, see README → Data storage.

## Public surface

Called from `electron/main.ts`, `electron/ipcHandlers.ts` (shared by IPC and the web server), `electron/release.ts`, `electron/machines.ts`, and the ticket CLI (`scripts/pt.mjs`). The methods a replacement has to get right first:

| Method | Used by |
|--------|---------|
| `new StateRepository(userDataPath, userId = 'local', { runsMigrations = true })` | app startup. Throws on a corrupt or unreadable file, and startup then shows an error dialog and quits. The CLI passes `runsMigrations: false`: no migration or backfill runs, a missing file or an older schema throws, and a newer schema is read-only |
| `getState(): Project999State` | `project-state:get`, `project-state:refresh`, and path checks in every IPC handler that takes a project path (`assertScannedProjectPath`) |
| `saveState(state): Project999State` | `project-state:save` |
| `hasExternalChanges(): boolean` | 10-second poll (`EXTERNAL_CHANGE_POLL_MS`) that tells the renderer to refresh |
| `closedTicketMetrics(projectPaths, windows)` | `metrics:get` |
| `completedWorkOf(projectPath)` | `metrics:report` |
| `moveReleasedTickets(projectPath, ticketIds, version)` | `release:run`, on the startup repository instead of a window's, so every window sees the write as an outside change. All-or-nothing: rolls back unless every ticket is still in `in-dev` for that project |

| `createTicket(projectPath, ticket)` | `ticket:create`, `pt ticket create`. Assigns the number inside the write |
| `updateTicket(id, patch)` | `ticket:update`, `pt ticket update`, `pt ticket pr`. `patch` can be a function of the current ticket, run inside the write |
| `moveTicket(id, { toLaneId, fromLaneId?, patch? })` | `pt ticket move`, `pt ticket update --to`. Lane guard, field patch and landing in one write. Lands like a Full auto completion move (`ticketLandedInLane` in `src/shared/moveRules.ts`) |
| `deleteTicket(id)` | `ticket:delete` |
| `readProject(projectPath)`, `lanesOf(projectPath)`, `ticketNumbered(projectPath, number)` | `pt`, to find a board and a ticket without reading the whole state |

Lanes, projects, workflows, the lane and workflow stores and settings have their own row-level methods, called from `electron/ipcHandlers.ts` and `electron/machines.ts`. `addProjectMember` is the only public write that only tests call.

## What callers assume

- **Synchronous calls.** Every method returns a value directly; nothing is awaited. Path checks call `getState()` inline in the middle of a handler.
- **One local file.** `<userData>/project999.sqlite`, opened once at startup and held for the life of the process. No connection pool, no reconnect.
- **Per-user scoping.** The constructor takes a `userId` (`'local'` today). Scan directories and settings belong to that user. Projects, lanes and tickets are shared rows, visible to members of the project.
- **Whole-state in, changed rows out.** The renderer sends the whole `Project999State`. `saveState` compares it with the state it last returned and writes only the differences: changed fields for tickets, changed rows for everything else.

## Outside writers

Other processes write to the same file: a second app instance, the ticket CLI (`bun run pt`), the `sqlite3` CLI, the local web server (`electron/web/server.ts`).

The web server is a second caller of `StateRepository`. It opens one instance per browser tab, not one per server: one shared instance would share one diff baseline, so a stale tab's `saveState` could write old values over another tab's edits. With one connection per tab, a write from one tab moves `data_version` for the others and the poll below picks it up.

- WAL mode plus `busy_timeout = 5000`, so readers don't block the writer and a competing writer waits instead of failing. Writes use `BEGIN IMMEDIATE`.
- `hasExternalChanges()` compares `PRAGMA data_version` with its value at the last read. The value only moves when another connection commits.
- Conflict model: last writer wins per field. Nothing merges or detects conflicts, except the optional `fromLaneId` guard on `moveTicket`.

## What a remote implementation would change

- **Go async.** The IPC handlers are already `async`, so `await repository.getState()` fits there. `assertScannedProjectPath` and the other inline `getState()` reads need an `await` or a cached copy of the scan directories.
- **Push instead of poll.** Swap the `data_version` poll for a change notification (websocket or server-sent events) that sends the same `project-state:external-change` event to the renderer.
- **Decide the conflict model.** Per-field last-writer-wins works for one person on several machines. Several people editing the same ticket need versioning on rows, an `updated_at` check on write, or merging.
- **Keep startup failure visible.** The local open can throw today. A remote store adds "server unreachable", which needs the same treatment: tell the user, don't hang.
- **Keep scan directories per machine.** `user_paths` lives on each machine because paths only make sense on the machine they came from. Don't sync them as shared data.
