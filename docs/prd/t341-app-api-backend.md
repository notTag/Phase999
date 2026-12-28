# #341 — Go backend 5/6: app can run on the API behind a setting

> **Do not start development until #340 is merged into `main`.** Order: #338 → #339 → #340 → #341 → #342. This slice calls the endpoints #338–#340 build. Design can go ahead. When development starts, first merge `main` into this branch and recheck the names below against what those tickets shipped.

## What
A config file that makes the desktop app and the local web server store their data through the Go API instead of the SQLite file. SQLite stays the default.

Slice 5 of 6 of #335. Parent PRD: `docs/prd/t335-go-backend-api.md`. Endpoints (E1–E45) and query audit: `docs/api/db-query-audit.md`.

## Who it's for
- **The developer trying the API:** runs the real app on it before anything depends on it.
- **Everyone else:** with no config file, nothing changes.

## Problem
Slices 2–4 build an API that nothing in the app uses, so it can't be proven. The app can't use it today because every storage call is synchronous and tied to one local file.

## How it should work

### Config file
`backend.json` in the app's data folder, next to `launch-settings.json`:

```json
{ "backend": "api", "url": "http://127.0.0.1:7338", "cliPath": "/absolute/path/to/the/cli" }
```

- No file means `sqlite`. With `"backend": "sqlite"` the other fields are ignored.
- In API mode `url` and an absolute `cliPath` are required.
- The URL must be `https`, or `http` on a loopback address, because every request carries the token. The client doesn't follow redirects, so the token can't leave that address.
- The token is read from the file #338 creates in the same folder, never from the config. It never appears in an error or a log.
- An unreadable file, invalid JSON, a missing field, a bad URL or an unknown backend stops launch. It never falls back to SQLite, which would split the data in two.
- The app reads the file once at launch. Changing it needs a relaunch.
- `PHASE999_USER_DATA` moves this file too, so a test copy never picks up the live setting.

### Launch in API mode
1. Read the config before `migrateLegacyUserData` and `assertDatabaseRenamed` in `electron/main.ts`, and before the same calls in `electron/web/server.ts`. API mode skips both, because they can open or refuse a SQLite file.
2. Call `GET /v1/health` with a 5 second limit. Check the token and that the schema version is the one this app expects.
3. If the server is unreachable, rejects the token or has another schema version, show the startup error dialog and quit. The dialog names the URL and the reason. The current text talks about a database file, so API mode needs its own.
4. The web server has no dialog. It prints the same message and exits with code 1.
5. Seed or upgrade the default orchestrator prompt through E20, as the SQLite constructor does.

No SQLite file is opened, created or snapshotted in API mode.

### Storage interface
- Extract an async interface from the `StateRepository` methods that `main.ts`, `ipcHandlers.ts`, `release.ts`, `machines.ts` and `lanePromptFolder.ts` call. Callers `await` it.
- `close`, `hasBaseline` and `hasExternalChanges` stay synchronous. In API mode they only read client state.
- The SQLite class keeps its synchronous transactions and prompt-file callbacks. Only its outside surface becomes async. `scripts/lib/ticket-cli.mjs` and `evals/harness.ts` also use the class and must keep working.
- `updateTicket` with a function as its patch is used only by `pt`, so it stays out of the interface.
- `peekState` and `scanDirectories` are missing from the audit's method table. Both use E15. `peekState` must not move the baseline.
- One API client per window and per browser tab, each with its own baseline and client id. The startup instance that releases use has its own too, so windows see a release as an outside change.

### Writes in API mode
- `saveState` sends only the differences from the baseline. Last writer wins per field.
- One write at a time per instance. Two overlapping saves would diff against the same baseline, and the second would resend the first one's fields over someone else's newer edit.
- A timed-out write may have been committed. Report the failure and reload; never resend it.
- Prompt files stay in Electron. Publish sends the text. Add, update and restore follow the two-call sequence that #340 ships. On any failure, including a 409, the app restores the old files.

### Changes from outside
- Each window's client keeps the E17 stream open. An event from another client id marks the instance as changed. Its own writes are ignored.
- The app sends the existing `project-state:external-change` event at once. The existing poll (`EXTERNAL_CHANGE_POLL_MS`) stays as the retry, because the renderer skips a refresh while the user is typing.
- The mark is cleared just before a state read starts, and set again if that read fails. A change that lands during the read then isn't lost.
- A failed write and a reconnect set the same mark. That one mechanism covers reloading in every case, because missed events aren't replayed.
- `hasExternalChanges` returns false while disconnected. Otherwise the poll would raise an error every few seconds.

### Server lost while running
The action fails with the usual error notice. The client keeps reconnecting, with a growing delay up to 30 seconds, and reloads once it is back. No relaunch needed.

### Menu
In API mode **Back Up Database Now** is disabled. So is **Show Backups in Finder**, because its snapshots are of the stale SQLite file. Both work as today in SQLite mode.

### `bun run pt` and `set-ticket-version`
#339 leaves both on SQLite and expects this ticket's setting to switch them. In API mode `bun run pt` runs the CLI at `cliPath` with the same arguments and exit code. `set-ticket-version.mjs` runs that CLI's `ticket version`. Neither opens SQLite in API mode, and a broken config is an error there too.

### Handlers to check once async
Handlers that read and then write without yielding today can interleave.

| Where | What to get right |
|---|---|
| `withPromptFiles`, `workflow:clone`, `lane:create`, `pullSharedUpdates`, `pullEachLaneUpdate` | `await` inside the `try`, or the rollback or fallback never runs |
| `ticket:delete` | Wait for the delete before removing attachments |
| `machines.ts`: save, remove, set remote path | Read, change and write back one list. Run them one at a time so two quick saves both land |
| `project-state:get`, `lane:ensure-markdown-files`, `workflow:activate`, `lane-store:restore` | Read, then write |
| `openProjectIn`, `registerReleaseIpc` in `main.ts` | Use `assertScannedProjectPath` synchronously. A missing `await` would skip the path check |

A forgotten `await` on a path check is a security bug, so the type checker or a test must catch it.

### README
Cover the config file, `pg_dump` for backups, and going back to SQLite: the old file is untouched but stale, and API-mode changes aren't copied back. Until #342, agent prompts still name the SQLite file, so agents' ticket moves would be lost. API mode is for trying out until then, not for real boards with agents.

## Tests
- Behavior tests run against both backends. Tests of the SQLite file itself (migrations, backfills, snapshots) stay SQLite-only.
- Each API test run gets its own database, server and token folder, and never touches the live ones.
- CI needs a Postgres service and Go in the job that runs `bun run test`. Without Postgres, API tests may be skipped on a developer's machine but must fail in CI.
- Test windows have #341 in their title and are closed afterwards.

## Acceptance criteria
- [ ] The storage behavior tests run against both backends
- [ ] No files under `src/` change for the switch itself
- [ ] With no config file the app behaves exactly as before
- [ ] With the server down, launch shows the error dialog and SQLite is not opened
- [ ] A broken config file or unknown backend shows the error dialog, and SQLite is not opened
- [ ] A plain `http` URL on another host is refused
- [ ] A rejected token at launch shows the error dialog naming the URL, and the token is not in it
- [ ] A server with another schema version is refused at launch
- [ ] A write from another client reaches an open window, and the window ignores its own writes
- [ ] An outside change that arrives while the user is typing shows up after they stop
- [ ] After the server restarts, the app reconnects and reloads without a relaunch
- [ ] A timed-out write is not sent twice, and the window reloads
- [ ] A failed store add, pull or restore puts the prompt files back on both backends
- [ ] Two overlapping saves from one window don't overwrite another client's edit
- [ ] Two quick machine saves both land
- [ ] A project path outside the scan directories is still refused by every handler that checks it
- [ ] The local web server runs on either backend
- [ ] Back Up Database Now and Show Backups in Finder are disabled in API mode
- [ ] In API mode `bun run pt` and `set-ticket-version` go through the CLI and leave the SQLite file alone
- [ ] The README covers the config file, `pg_dump`, going back to SQLite, and the limit on agents until #342
- [ ] `bun run test`, `bun run typecheck` and `go test ./...` pass, with Postgres in Docker

## Out of scope
- Prompt, eval and feature map changes (#342)
- A Settings screen for the backend
- Copying API-mode changes back to SQLite
- Bundling the server or Postgres with the app, or starting them from it

## Risks
- **Size.** Going async touches nearly every handler. Do it first as its own commit, with SQLite only and all tests passing, then add the API client.
- **Slower path checks.** Most handlers read the scan directories, which becomes a request each. Measure first. If it is noticeable, cache them in the client and drop the cache on an outside change.

## Design
Mock: `Design/t341-api-backend-startup.html`. Attached to the ticket as "Design 1". The dialogs, menu and terminal are native, so the exact text and the disabled states are the spec, not the drawn windows. Made as an HTML mock, not in Stitch, which can't draw native macOS UI.

**Dialog:** `dialog.showErrorBox`, one OK button, then quit. The body is three blocks with a blank line between them: where, reason, fix. The fix ends with "The SQLite file was not opened."

**Setting errors.** Title: "Phase999 could not read its backend setting". Where: full path of `backend.json`. Fix: "Fix the file, then reopen Phase999."

| When | Reason |
|---|---|
| Can't be read | The file could not be read (`<code>`). |
| Invalid JSON | The file is not valid JSON. |
| Unknown or missing backend | "backend" must be "sqlite" or "api". |
| No URL | "url" is required when "backend" is "api". |
| Bad URL, or `http` on another host | "url" must start with https://, or with http:// for a server on this Mac (127.0.0.1 or localhost). Requests to it carry your API token. |
| CLI path missing or not absolute | "cliPath" must be the full path to the CLI, starting with "/". |

**API errors.** Title: "Phase999 could not connect to its API". Where: the URL.

| When | Reason | Fix |
|---|---|---|
| Unreachable | The server could not be reached (`<code>`). | Start the server, then reopen Phase999. |
| 5 second limit | The server did not answer within 5 seconds. | Check the server, then reopen Phase999. |
| Token file missing, empty or unreadable | The API token could not be read from `<path>`. | Start the server with this data folder to create it, then reopen Phase999. |
| 401 | The server rejected the API token in `<path>`. | Start the server with this data folder, then reopen Phase999. |
| Another schema version | The server has schema version `<n>`. This app needs version `<n>`. | Update whichever is older, then reopen Phase999. |
| 503 | The server can't reach its Postgres database. | Start Postgres, then reopen Phase999. |
| Redirect, or not the Phase999 API | The address answered, but not as the Phase999 API (HTTP `<status>`). | Check "url" in backend.json, then reopen Phase999. |

- A failure while seeding the default prompt (launch step 5) uses the same API texts. Any other error status: "The server returned an error (HTTP `<status>`)." with the fix "Check the server, then reopen Phase999."
- **Nothing secret in the text:** never quote values from the config or the JSON parser's message, which includes part of the file. Show only the URL's origin, without a user name, password or query
- **No tip to delete `backend.json`.** That would open the stale SQLite file. Going back is covered in the README
- **Web server:** the same title and body on stderr, then exit code 1. `server.ts` also builds its own "could not open its database" text when a new browser tab connects; in API mode it uses these texts too
- **File menu in API mode:** both backup items stay in place, disabled, each with a visible second line (`sublabel`), because a disabled item can't rely on hover to explain itself
	- Back Up Database Now: "Not available on the API. Use pg_dump."
	- Show Backups in Finder: "Not available on the API."
	- `sublabel` needs macOS 14.4 or later. Before that, the items are only disabled
- **Launch wait:** no loading window for the 5 second check. The app sits in the Dock, as it does today while the database opens

Not checked: the real dialogs and menu in the running app. Check there that the longest texts (bad URL, token file) wrap well and that the second line shows on a disabled item.

## Branch / worktree
- Branch: `t341-go-backend-5`
- Worktree: `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t341`

## Open questions
None
