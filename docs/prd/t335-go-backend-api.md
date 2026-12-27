# #335 — Go API backed by Postgres, built from the DB query list

## What
A local Go server in `server/` that owns all database access, plus a small CLI for agents. Agents and the app stop running raw SQL. Postgres sits behind the API; SQLite stays the default until the API is proven.

## Who
- **Ticket agents, lane orchestrators, the Lead orchestrator:** they read and move tickets with one command instead of hand-written `sqlite3`.
- **The app's user:** no visible change. They get a backend that can later be hosted.
- **Developers:** one file that lists the whole API, and one layer that knows about Postgres.

## Problem
- Agents rewrite the same few lookups every session, guess column names, and wrap each write in a backup and integrity check. The audit counts about 3,800 logged statements, nearly all of them about one ticket in one project.
- Rules such as "clear `move_to_lane_id` when moving" live in prompts and memory, so an agent can forget them.
- A SQLite file on one disk can't be hosted, and access rules can't be enforced on it.

## Delivery: split before building
The ticket asks for a split, and its Next Lane rules skip Dev Planning. So In Development does the split first:

1. **Audit + pattern review.** Stays on #335 and this branch. Docs only.
2. **Server skeleton, Postgres schema, SQLite migration.**
3. **Ticket and lane endpoints + agent CLI.** The biggest win for agents.
4. **Remaining endpoints:** projects, settings, workflows, both stores, metrics, release, state, change stream.
5. **App switch:** async storage interface, API-backed implementation, the setting.
6. **Prompts + evals + feature map.**

Slices 2–6 are #338, #339, #340, #341 and #342 in the `backlog` lane, each depending on the one before. #335 is done when slice 1 is merged and those tickets exist. The acceptance criteria below are grouped by slice so each can be copied over.

## Overlap with #329
#329 is Done and its SQLite-backed agent CLI (`bun run pt`) is merged in PR #358, so there is nothing to close.
- Slice 3 keeps `pt`'s command names and options and swaps SQLite for the API. Never ship two agent CLIs.
- Missing from `pt` today: `ticket list`, `ticket checklist`, `ticket version`. `ticket update --next-lane` covers `ticket next-lane`.
- Its pattern notes are in `docs/research/t329-db-query-patterns.md`. The audit's counts replace the ones there.

## How it should work

### Slice 1: audit
Write `docs/api/db-query-audit.md`. One row per query **shape** (literals removed), not per log line. Columns: SQL, who runs it, read or write, tables, purpose, verdict (endpoint / merged into / remove).

`docs/dbQueryList.md` is about 4,600 lines, not short as the ticket's audit section says. It covers agents only, so add:
- Prompt builders: `src/shared/agents.ts` (`localNextLaneWriteLines`), `src/shared/orchestrator.ts` (ticket state, Warp handoff, headless run status, Lead board state)
- `SwimlaneAgentPrompt/`: the orchestrator prompts for Idea, PRD, In-Development, Merge-Request and In-Dev-Env contain `sqlite3`; read the rest too
- `electron/storage/stateRepository.ts`, `electron/storage/snapshots.ts`, `electron/userDataMigration.ts`
- `scripts/set-ticket-version.mjs`, `scripts/scale-test.mjs`, `scripts/test-app.mjs`, `scripts/lib/`, `evals/harness.ts`, `evals/behavioral/sync.eval.test.ts`

Then write the pattern findings into the ticket and the same file: near-duplicates, reads that go together, writes that must be atomic, callers, and SQL to drop. Likely candidates to drop: `.backup` and `integrity_check` per write, schema probes, test-instance seeding. File feature ideas as separate tickets.

### Server
- Layers, dependencies pointing inward: `routes.go` (every method, path, handler) → handler → adapter → gateway interface → Postgres gateway. The interface is declared by the adapter package. Only the gateway imports the Postgres driver.
- Standard library `net/http` for routing. `pgx` for Postgres. Schema files embedded in the binary. No framework, no ORM.
- Listens on `127.0.0.1` only. Connects through `DATABASE_URL`. A compose file runs Postgres for development.
- Every write that touches more than one row runs in one transaction.
- Errors are JSON with a stable code: 400 invalid, 401 no or bad token, 404 missing, 409 guard failed or workflow locked.

### Endpoints
The final list is section 6 of `docs/api/db-query-audit.md` (E1–E45), where each route names the query it came from. The list below was the starting point. Projects are identified by path, passed as a query or body value because paths contain slashes.

- `GET /v1/tickets?project=&number=` — the most repeated lookup; also filters by lane, and by a list of numbers for orchestrators
- `GET /v1/tickets/{id}` — ticket with its parsed agent run
- `POST /v1/tickets` — create; the server assigns the number
- `PATCH /v1/tickets/{id}` — any editable field, including checklist, version, PR, branch, worktree
- `POST /v1/tickets/{id}/move` — `to`, optional `from`
- `PUT /v1/tickets/{id}/next-lane` — sets `move_to_lane_id`, optional expected lane
- `DELETE /v1/tickets/{id}`
- `GET /v1/lanes?project=` — plus create, update, reorder, delete
- `POST /v1/releases` — moves released tickets, all or nothing
- `GET /v1/state` and `POST /v1/state/changes` — full load, and one transactional set of changed rows
- `GET /v1/events` — change stream
- Projects, settings, workflows, lane store, workflow store, metrics — one group each, mirroring `StateRepository`

### Rules the server must keep
- **Move:** in one transaction, check that the target lane exists on that board (`unassigned` is valid without a row), check `from` if given, set the lane, clear `move_to_lane_id` and `ready_lane_id`, clear `next_lane_rules_json` when its rule is unconditional (`ticketLandedInLane`), stamp `updated_at`. A `from` mismatch, or a move to the current lane, returns 409 and changes nothing. Releases land the same way.
- **Numbering:** lock the project row, then take the next number. `UNIQUE (project_path, number)` is the backstop.
- **Workflow lock:** same checks and messages as `StateRepository` today. It differs per endpoint: see "Workflow lock per endpoint" in section 5 of the audit.
- **Missing lanes:** return the stored `lane_id` unchanged. The app only shows such a ticket under No status (`normalizeBoard`) and keeps its lane on save (`keepParkedLaneIds`), so the server must not move it.
- **`updated_at`:** stamped unless the caller sends it, even as null. Marking a run as seen relies on this.

### Database
- Apart from the sequence columns below, same tables, column names and constraints as `electron/storage/schema.ts` (version 12 today), including its indexes and dormant columns.
- The seven triggers are ported as Postgres triggers, not adapter code, so a direct write can't skip lane timing or `closed_at`.
- Timestamps and `*_json` columns stay `text`. This keeps copied values identical and lets rows with malformed JSON migrate. The API validates JSON on write. Moving to `timestamptz` and `jsonb` is a later step.
- 0/1 flags stay `integer` with a `CHECK (… IN (0, 1))`. Stored lane payloads (`lanes_json`, `lane_json`) hold raw lane rows, and `synced_fingerprint` is a hash of that JSON, so `true` in place of `1` would make every linked lane look edited.
- `lane_store_versions` and `workflow_store_versions` get a sequence column, filled from SQLite's `rowid` order during migration. Version numbers and tie-breaks use `rowid` today, and Postgres has none.

### Migration
A server subcommand, for example `migrate-sqlite <file>`:
- Reads a snapshot of the SQLite file, never the live one, and never writes to the source.
- Refuses a source that isn't at the expected schema version, and a target that already has data. The `local` user row the server creates at startup doesn't count as data.
- Refuses a source with foreign key violations, lane visits of deleted tickets, or `images_json` paths still under the old `Project999` folder. The message says to open the file in the current app once, which repairs all three.
- Decodes text stored as BLOB; a bare `readfile()` writes one.
- Copies with triggers off (`ALTER TABLE … DISABLE TRIGGER USER`, which keeps foreign key checks on), so existing `closed_at` and lane visits are kept, not regenerated. Resets the lane-visit id sequence afterward.
- Prints source and target row counts per table. Any mismatch rolls everything back and exits non-zero.

### Agent CLI
Same binary as the server, so there is one thing to build. Commands: `pt`'s current ones with the same options (`ticket get`, `ticket update`, `ticket move`, `ticket pr`, `ticket agent-run`, `ticket create`, `lanes list`), plus `ticket list`, `ticket checklist` and `ticket version`.
- Project defaults to the main checkout of the current repo, also from inside a worktree.
- `move` accepts a lane id or name; an ambiguous name is an error.
- Long text comes from a file option. JSON output, non-zero exit on failure, and errors that list the valid field names.
- Reads the token from its file. The token never appears in a prompt, an argument or a log.
- `ticket version` keeps the all-or-nothing behavior of `set-ticket-version.mjs`.

### Auth
- One token per install, generated on first run, stored in the app's data folder with mode 0600.
- Required on every route, change stream included. Compared in constant time.
- The auth step resolves the token to a user (`local` today) and passes that user down, so real users can replace the token later without changing the adapters.

### App
- `StateRepository` is synchronous and an HTTP client can't be. Extract an async interface from its public methods and make callers `await` it. The SQLite class keeps its logic behind that interface.
- The API-backed implementation keeps the per-instance baseline and sends only the differences, as `saveState` does now. Last writer still wins per field.
- Publish, clone and store methods take callbacks that read or write prompt files. File access stays in Electron: it sends prompt text to the API and writes back what the API returns.
- **Setting:** a small config file in the app's data folder holds the backend (`sqlite` or `api`), URL and CLI path. No Settings screen, so the renderer doesn't change. Default is `sqlite`.
- **Server unreachable or token rejected at launch:** the startup error dialog names the URL, then the app quits. It never falls back to SQLite, because that would split the data in two.
- **Server lost while running:** the action fails with the usual error notice. The app reconnects and reloads state.
- **Changes from outside:** Postgres `NOTIFY` carries ids only, because its payload size is limited. The server pushes it over SSE and the app sends the existing `project-state:external-change` event. Each connection sends a client id so the app ignores its own writes. After a reconnect the app always reloads, because missed events aren't replayed.
- **Backups:** File → Back Up Database Now is disabled in API mode; the README documents `pg_dump`.
- **Going back to SQLite:** the old file is untouched but stale. Changes made in API mode aren't copied back. Say so in the README.
- The local web server gets the same backend choice, still one instance per tab.

### Prompts
- In API mode the builders emit CLI commands; in SQLite mode they emit today's `sqlite3` commands. Both have tests.
- The app passes the CLI's quoted absolute path, the way it passes the database path today, because agents run in other repos.
- Saved prompts that use `{{database_path}}` keep working in SQLite mode. In API mode, a prompt that still contains `sqlite3` gets a line telling the agent the SQLite file is not live and to use the CLI.
- In `SwimlaneAgentPrompt/`, change only the lines that name `sqlite3`.
- Agents on SSH machines still can't reach the tracker, as today.
- The user's global `CLAUDE.md` also teaches `sqlite3` edits. It is outside this repo, so slice 6 proposes the replacement text and doesn't edit it.

## Acceptance criteria

**Slice 1 (#335)**
- [x] `docs/api/db-query-audit.md` covers every source listed above, one row per query shape
- [x] Pattern findings are in the ticket, and the endpoint list names a pattern or query for each endpoint
- [x] Tickets exist for slices 2–6 and for any feature ideas
- [x] #329 is Done, and slice 3 builds on its `pt` CLI

**Slice 2**
- [ ] All 15 tables, their indexes and the seven triggers exist in Postgres
- [ ] Trigger tests against a real Postgres match SQLite's results for insert, move, move between closing lanes, and flagging a lane
- [ ] Migrating a copy of a real database reports equal counts for every table; a forced mismatch leaves the target empty
- [ ] Existing `closed_at` and lane visits are unchanged after migration

**Slice 3**
- [ ] `routes.go` lists every endpoint; handlers contain no SQL; only the gateway imports `pgx`
- [ ] A move clears `move_to_lane_id`, and a wrong `from` returns 409 with nothing changed
- [ ] Two simultaneous creates on one board get different numbers
- [ ] Requests without the token get 401, and the token file is mode 0600
- [ ] Every agent ticket or lane query in the audit whose verdict is an endpoint has a CLI command

**Slice 4**
- [ ] Every public `StateRepository` method the app calls has an endpoint
- [ ] A write from another client reaches an open change stream within 1 second
- [ ] A set of changes with one bad row writes nothing

**Slice 5**
- [ ] The storage behavior tests run against both backends
- [ ] No files under `src/` change for the switch itself
- [ ] With no config file the app behaves exactly as before
- [ ] With the server down, launch shows the error dialog and SQLite is not opened

**Slice 6**
- [ ] In API mode, no command the app builds uses `sqlite3`
- [ ] The behavioral evals pass in API mode, with the harness reading results through Postgres or the API
- [ ] `feature-map.md` section 4.2, `docs/storage-seam.md` and the README are updated

**Every slice:** `bun run test` and `bun run typecheck` pass; from slice 2, `go test ./...` passes with Postgres in Docker, and every endpoint has a test.

## Out of scope
- Hosting, TLS, or bundling the server or Postgres into the packaged app
- Multi-user accounts, roles, and recording which agent made a change
- Replacing project paths with ids, which multi-user needs later
- Removing SQLite, or syncing Postgres back to it
- Conflict detection beyond the move guard

## Risks
- **Two copies of the rules.** `StateRepository` is about 2,400 lines, and the Go adapters reimplement much of it. Running the same tests against both backends is the guard. New storage features have to land in both until SQLite is dropped.
- **Going async.** Handlers that read and then write without yielding today will be able to interleave. Slice 5 must check each one.
- **Backend choice.** #78 recommended Cloudflare, and the multi-user draft PRD recommended Supabase. This ticket picks Postgres with our own API, which could still run on Supabase's Postgres but not on Cloudflare D1.

## Design
Not needed. There is no UI: the setting is a config file and the error dialog already exists.

## Branch / worktree
- Branch: `t335-build-go-backend`
- Worktree: `/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t335`

## Open questions
None
