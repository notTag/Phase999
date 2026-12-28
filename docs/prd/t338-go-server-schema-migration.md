# PRD: Ticket #338, Go backend 2/6: server skeleton, Postgres schema, SQLite migration

Parent: #335, `docs/prd/t335-go-backend-api.md`. Query audit: `docs/api/db-query-audit.md`. Next slice: #339.

## What we're building
The base of the Go API, in a new `server/` module:
1. A local HTTP server with its layers, token check and one route, `GET /v1/health`
2. The Postgres version of today's SQLite schema, including its seven triggers
3. `migrate-sqlite <file>`, a command that copies a SQLite database into Postgres

The app keeps using SQLite. Nothing calls the server yet.

## Who it's for
- **Developers of slices 3–6 (#339–#342):** they add endpoints on top of a tested server and schema.
- **The app's user:** no visible change. Later they can move their boards to Postgres without losing data.

## Problem it solves
The endpoints in #339 and #340 need a schema that behaves exactly like SQLite and real data to run against. Lane timing, `closed_at` and store version order are easy to lose in a copy, and hard to repair once agents write to the new database.

## How it should work

### Server
- Layers, dependencies pointing inward: `routes.go` (every method, path, handler) → handler → adapter → gateway interface → Postgres gateway. The adapter package declares the interface. Only the gateway imports `pgx`; the migration writes to Postgres through it.
- Standard library `net/http`, `pgx`, schema files embedded in the binary. No framework, no ORM.
- Listens on `127.0.0.1` only.

| Setting | Variable | Default |
|---|---|---|
| Postgres | `DATABASE_URL` | none; missing means exit with an error |
| Port | `PHASE999_API_PORT` | 7338; exit with an error if taken |
| Data folder | `PHASE999_USER_DATA` | `~/Library/Application Support/Phase999` |

- **Startup:** if the database is empty, create the schema, record version 12 in `schema_meta` and add the `local` user with the same values as `ensureUser` in `stateRepository.ts`. All of it is one transaction under a Postgres advisory lock, so two servers starting together don't collide. Refuse to start on any other schema version, on tables without a version, or if the server encoding isn't UTF-8.
- **Health:** 200 with `{"status":"ok","schemaVersion":12}`. If the database can't be reached, 503 with code `database_unavailable`.
- **Errors:** JSON with a stable code: 400 invalid, 401 no or bad token, 404 missing, 409 guard failed or workflow locked, 503 database down. The default plain-text 404 and 405 replies of `net/http` become JSON too.
- Every write that touches more than one row runs in one transaction.
- Errors and logs never contain the token or the `DATABASE_URL` password.

### Token
- One per install, from `crypto/rand`, created on first server start in `<data folder>/api-token` with mode 0600. Two servers starting together end up with the same token. An existing file with wider permissions is tightened; an empty one is an error.
- Checked before routing, so an unknown path without a token is also 401. Compared in constant time.
- The check resolves the token to a user (`local` today) and passes that user down, so real users can replace the token later.
- Tests always set `PHASE999_USER_DATA`. `migrate-sqlite` doesn't need or create a token.

### Schema
- The source is `SCHEMA_SQL` + `ADDED_COLUMNS` + `workflows_by_display_number` in `electron/storage/schema.ts`: 15 tables, 9 named indexes, dormant columns included. `SCHEMA_SQL` alone misses columns such as `projects.active_workflow_id`.
- **Text:** every text column is `text COLLATE "C"`, which sorts by byte as SQLite does.
- **Timestamps and `*_json`:** stay `text`, so copied values are identical and malformed JSON still migrates.
- **0/1 flags:** `integer` with `CHECK (… IN (0, 1))`. `synced_fingerprint` hashes raw lane rows, so `true` in place of `1` would make every linked lane look edited. The flags are:
	- `projects`: `has_git`, `has_package_json`, `has_readme`, `archived`, `lead_orchestrator_poll_active`
	- `swim_lanes`: `auto_run_worktrees`, `full_auto`, `closes_ticket`, `is_unassigned`, `agent_sets_version`, `waits_for_pull_request_merge`, `orchestrator_poll_active`, `stacks_below_previous`
	- `tickets`: `full_auto`, `move_on_complete`
	- `workflows`: `locked`
	- `ticket_lane_visits`: `backfilled`
- **Other integers:** `bigint`, since SQLite integers are 64-bit.
- **Sequence column:** only `lane_store_versions` and `workflow_store_versions` get one. Their version numbers and tie-breaks use `rowid` today, and Postgres has none.
- **Triggers:** all seven become Postgres triggers with the same names, so a direct write can't skip them. `IS NOT` becomes `IS DISTINCT FROM`. Times use `statement_timestamp()` in SQLite's format (UTC, milliseconds, `Z`); `now()` would give two moves in one transaction the same time.
- **Drift check:** SQLite stays in use until #341 and later, so the two schemas can drift. A checked-in SQL file generated from `schema.ts` gives the Go tests a real SQLite schema. `bun run test` fails if that file is stale, and a Go test fails if Postgres lacks a table, column or index it has.

### Migration
1. **Snapshot.** Open the source read-only (`mode=ro`), `VACUUM INTO` a private temporary folder (mode 0700), and read only that copy. Delete it on success, failure and Ctrl-C. Commits still in the `-wal` file are included, so the live path is safe to pass.
2. **Check the source.** Refuse, changing nothing, when it has:
	- a schema version other than 12
	- foreign key violations, or lane visits of deleted tickets
	- `images_json` containing `/Project999/attachments/` or `/Project Tracker/attachments/`. Match the folder, not the bare name: #302 has a valid attachment called `t302-rename-to-project999.md`
	- workflows without a `display_number`, or store entries without a version
	- a column Postgres doesn't have that holds data. If it is empty in every row, skip and report it, as with the live file's `swim_lanes.auto_run_json`
3. **Check the target.** Create the schema if the database is empty. Refuse if any table has rows other than what startup creates: the `schema_meta` row and the `local` user.
4. **Copy.** One transaction, under the same advisory lock as startup, parents before children, columns matched by name. Triggers are off through `ALTER TABLE … DISABLE TRIGGER USER`, which keeps foreign key checks on, and back on before commit. The source's `local` user replaces the created one. The sequence columns follow `rowid` order.
5. **Finish.** Reset the lane-visit id sequence and both version sequences past their highest value. Print source and target counts per table. A mismatch rolls everything back.

- Text stored as BLOB is decoded.
- A value Postgres can't store stops the migration and names the table, column and row key: a NUL character, invalid UTF-8, text or a fraction in an integer column, a flag other than 0 or 1, or a null primary key, which SQLite allows in text keys.
- Every refusal exits non-zero and leaves the target's data as it was.
- Each message says how to fix it. "Open the file in the current app once" fits only what a launch repairs: older schema versions, rows of deleted projects, lane visits of deleted tickets, old attachment folders, unnumbered workflows and missing store versions. Launch doesn't repair other foreign key violations, such as an unknown assignee, so for those list the rows.
- Reads SQLite with `modernc.org/sqlite` (no C compiler). Outside tests, only the migration package imports it.

**Checked with `modernc.org/sqlite` v1.64.0 on a small WAL database:** a read-only `VACUUM INTO` works with the writer open and closed, includes uncheckpointed rows, and leaves the source file and any existing `-wal` byte-identical. It updates `-shm`. If the source had no `-wal` or `-shm`, SQLite leaves an empty `-wal` and a `-shm` beside it. Leave them: deleting them could hit an app that has just opened the file. "Byte-identical" therefore covers the database file, not `-shm`.

### Development and CI
- A compose file runs Postgres, pinned to one major version and bound to `127.0.0.1` on a port other than 5432. CI uses the same version.
- Go tests read `TEST_DATABASE_URL`, never `DATABASE_URL`, so they can't touch real data. Each test creates its own database and drops it afterwards. With no Postgres they fail, not skip.
- `.github/workflows/ci.yml` gets a separate Go job with a Postgres service. `bun run test` doesn't run Go tests.
- The README gets a short section: start Postgres, run the server, migrate, run the tests.
- `server/` is not packaged into the app.

## Acceptance criteria
- [x] All 15 tables, 9 named indexes and seven triggers exist in Postgres, and the drift check fails when a column is added to `schema.ts` only
- [x] The same statements give the same `closed_at`, lane position and lane visits in SQLite and Postgres, comparing times by null or not null and format: insert, insert into a closing lane, move, move between closing lanes, move out of a closing lane, flag and unflag a lane, insert a flagged lane
- [x] Two moves in one transaction get their own statement's timestamp
- [x] Migrating a copy of a real database reports equal counts for every table; a forced mismatch leaves the target empty
- [x] Existing `closed_at` and lane visits are unchanged after migration, and store versions keep their order
- [x] After migration, a new ticket, lane visit and store version insert without an id clash, and triggers are on
- [x] An old-folder attachment path, an orphaned lane visit, a filled unknown column, a wrong schema version and each unstorable value are refused, with the target left empty
- [x] A target that already has a project is refused and unchanged
- [x] The source database file is byte-identical after migration, rows only in `-wal` are copied, and the temporary snapshot is gone after success and failure
- [x] `/v1/health` returns 401 without the token, 200 with it and 503 with Postgres stopped; the token file is mode 0600
- [x] An unknown route returns a JSON 401 without the token and a JSON 404 with it
- [x] The server refuses a schema version other than 12 and a taken port
- [x] `bun run test`, `bun run typecheck` and `go test ./...` pass, and CI runs the Go tests against Postgres

## Out of scope
- Ticket and lane endpoints and the CLI (#339), the other endpoints and change stream (#340), the app switch (#341), prompts and docs (#342)
- One-time SQLite backfills and launch repairs (audit rows S73 and S74), and seeding the default orchestrator prompt (S75), which stays with the app
- Copying Postgres data back to SQLite
- Bundling the server or Postgres into the packaged app

## Notes for development
- Docker Desktop has to be running for the Go tests. It was not running when this was written.
- The branch is behind `main`. Merge `main` first; `electron/storage` has no changes there.
- Idea lane check of a live snapshot, 2026-12-28: version 12, no foreign key violations, BLOB text, NUL characters or rows needing repair. This lane also found no null keys and no old-folder paths, so the live file should migrate as is.
- Order: #338 → #339 → #340 → #341 → #342, each merged before the next starts.

## Design
Not needed. Server, schema and a command-line tool only; nothing in the app's UI changes.

## Branch / worktree
- Branch: `t338-go-backend-2`
- Worktree: `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t338`

## Open questions
None
