# Storage seam

The app reaches its data through `StateStorage` (`electron/storage/storage.ts`), an async interface with two implementations:

- **SQLite, the default:** `sqliteStorage` wraps `StateRepository` (`electron/storage/stateRepository.ts`), which stays synchronous inside. `pt` and SQLite-mode evals use the class directly.
- **API:** `ApiStorage` (`electron/storage/apiStorage.ts`) calls the Go server. `backend.json` picks it; see README → Running the app on the API.

`prepareStorage` (`electron/storage/backend.ts`) picks one at launch. The same tests run against both. `scripts/set-ticket-version.mjs` writes `tickets.version` directly in SQLite mode. This page lists what callers depend on. For the tables themselves, see README → Data storage.

## Public surface

Called from `electron/main.ts`, `electron/ipcHandlers.ts` (shared by IPC and the web server), `electron/release.ts`, `electron/machines.ts`, and the ticket CLI (`scripts/pt.mjs`). The methods that matter most, as `StateRepository` has them:

| Method | Used by |
|--------|---------|
| `new StateRepository(userDataPath, userId = 'local', { runsMigrations = true })` | app startup. Throws on a corrupt or unreadable file, and startup then shows an error dialog and quits. The CLI passes `runsMigrations: false`: no migration or backfill runs, a missing file or an older schema throws, and a newer schema is read-only |
| `getState(): Phase999State` | `project-state:get`, `project-state:refresh`, and path checks in every IPC handler that takes a project path (`assertScannedProjectPath`) |
| `saveState(state): Phase999State` | `project-state:save` |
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

- **Async calls.** Every method returns a promise, except `close`, `hasBaseline` (a page without one can't save the whole state, and a reload drops it), `dropBaseline` and `hasExternalChanges`, which only read what the instance already knows. `bun run typecheck` fails on a promise nothing waits for (`scripts/typecheck-main-process.mjs`), so a path check can't be skipped by a missing `await`.
- **Synchronous prompt files.** `read` and `write` in `WorkflowPromptFiles` stay synchronous, because SQLite runs them inside a transaction. `keepWritten` says the write was saved, so a later failure must not roll the files back.
- **One local file (SQLite).** `<userData>/phase999.sqlite`, opened once at startup and held for the life of the process. No connection pool, no reconnect.
- **Per-user scoping.** The constructor takes a `userId` (`'local'` today). Scan directories and settings belong to that user. Projects, lanes and tickets are shared rows, visible to members of the project.
- **Whole-state in, changed rows out.** The renderer sends the whole `Phase999State`. `saveState` compares it with the state it last returned and writes only the differences: changed fields for tickets, changed rows for everything else.

## Outside writers

Other processes write to the same file: a second app instance, the ticket CLI (`bun run pt`), the `sqlite3` CLI, the local web server (`electron/web/server.ts`).

The web server is a second caller of `StateRepository`. It opens one instance per browser tab, not one per server: one shared instance would share one diff baseline, so a stale tab's `saveState` could write old values over another tab's edits. With one connection per tab, a write from one tab moves `data_version` for the others and the poll below picks it up.

- WAL mode plus `busy_timeout = 5000`, so readers don't block the writer and a competing writer waits instead of failing. Writes use `BEGIN IMMEDIATE`.
- `hasExternalChanges()` compares `PRAGMA data_version` with its value at the last read. The value only moves when another connection commits.
- Conflict model: last writer wins per field. Nothing merges or detects conflicts, except the optional `fromLaneId` guard on `moveTicket`.

## What prompts name

Agents reach the tracker from their own shell, so each prompt names it. `ticketTrackerOf` (`electron/ticketTracker.ts`) answers `app:ticket-tracker` with exactly one of:

- `databasePath`, on SQLite: prompts carry `sqlite3` commands on it.
- `cliPath`, on the API: prompts carry CLI commands, and no path of the SQLite file. It is `cliPath` from `backend.json`, or the launcher `<userData>/ticket-cli` when the port or data folder is not the CLI's default.

The renderer asks before it starts any agent or orchestrator. If the answer fails, nothing starts and a notice says why, because a guessed default would be the stale file.

## How the API implementation differs

- **One client per window and per browser tab**, each with its own baseline and `X-Client-Id`. Releases use the startup client, so every window sees them as an outside change.
- **Writes:** one at a time per client. `saveState` sends only the differences from the baseline (`stateChangesOf` in `electron/storage/stateChanges.ts`). Later reads wait for earlier writes. A save made while the window is still reading is compared with the state the window had, not with the one it is about to get.
- **A write whose answer never came may have been saved.** The failure is reported and the window reloads. The baseline stays as it was, because the renderer drops the failed edit too, so nothing is sent twice.
- **Outside changes** arrive on `GET /v1/events` (`electron/storage/apiEvents.ts`). An event from another client, a reconnect or a failed write marks the client changed and sends `project-state:external-change` at once. The 10-second poll stays as the retry. Reconnects back off up to 30 seconds, and `hasExternalChanges()` is false while disconnected.
- **Store writes** take two calls: get the prompts, write the files, then save with what was read back. Anything that fails before the save puts the old files back. If the answer to the save was lost, the client asks the server whether it landed, and keeps the files if it did.
- **Quitting** waits up to 10 seconds for writes that are still on their way (`settled`).
- **Startup** checks the token, the schema version and the database within 5 seconds, and stops with the reason instead of falling back to SQLite.
- **Path checks** read the scan directories with a request each, about 3 ms on a local server, so nothing is cached.
- **Scan directories are paths on one Mac.** A server shared between Macs would need them kept per machine.
