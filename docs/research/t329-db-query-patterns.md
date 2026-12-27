# #329 — Repeating patterns in dbQueryList.md

Source: `docs/dbQueryList.md` as of 2026-12-27 (4,614 lines, ~90 agent sessions).
Statements found: 2,943: 1,856 SELECT, 515 UPDATE, 490 PRAGMA, 32 INSERT, 27 DELETE. A further 349 `.backup` calls.
Counts come from normalizing literals to `?` and grouping. They are approximate because log entries are free-form.

## Where the queries go

| Table | Reads | Writes |
|---|---|---|
| tickets | 1,217 | 479 UPDATE, 8 INSERT |
| swim_lanes | 370 | 16 |
| projects / workflows / user_paths | ~120 | ~60 (almost all test-instance setup) |
| schema probes (`table_info`, `.schema`, `sqlite_master`) | 224 | — |

About 95% of the traffic is agents reading and editing **one ticket** in **one project**.

## Patterns → API calls

### 1. Resolve a ticket: (project, number) → row  ·  ~400 queries
`SELECT id, lane_id, title FROM tickets WHERE project_path=? AND number=?`, followed by about 650 more reads by `id`.
Every session does this twice: once to get the id, then again to reread fields by id.
→ `ticket get <number> [--project <path>] [--fields a,b]`. The project defaults to the main checkout of the current repo (the `git rev-parse --git-common-dir` dance agents redo every time).

### 2. List a board's lanes  ·  ~250 queries in 4 spellings
`SELECT id,name[,position] FROM swim_lanes WHERE project_path=? ORDER BY position`
→ `lanes list [--project]`. `ticket move` should also accept a lane **name** or **id** and resolve it itself, so agents don't need the list first.

### 3. Guarded lane move  ·  ~300 UPDATEs + ~100 verify reads
`UPDATE tickets SET lane_id=?, [move_to_lane_id=NULL,] updated_at=? WHERE id=? AND lane_id=?`
then `SELECT changes()` (32), `RETURNING` (68) or `SELECT lane_id FROM tickets WHERE id=?` (93+) to check that it moved.
The rules are scattered: compare-and-set on the old lane, clear `move_to_lane_id` (64, per the memory note), ISO `updated_at` with ms precision, and the lane must exist on that board.
→ `ticket move <number> --to <lane> [--from <lane>]`: one transaction that validates the target lane, does compare-and-set, clears `move_to_lane_id`, stamps `updated_at`, and prints the new row or fails non-zero on a guard miss.

### 4. Field writes, mostly from a file  ·  ~180 UPDATEs, 160 `readfile()`
Most common column sets: `description` (± lane / move_to), `branch_name + worktree_path + labels_json + description`, `images_json`, `labels_json`.
`CAST(readfile(?) AS TEXT)` is needed every time because a bare `readfile()` stores a BLOB, which is a known footgun. Appends use `description || CAST(readfile(...))`.
→ `ticket update <number> [--description-file f | --append-description-file f] [--branch b] [--worktree p] [--labels a,b] [--images-file f]`. It always writes TEXT and always stamps `updated_at`. Combined with `--to` it does field writes and the move atomically (agents already batch these in `BEGIN…COMMIT`).

### 5. PR link/state  ·  ~60 UPDATEs, ~40 reads
`pull_request_url`, `pull_request_state`, sometimes together with a lane move.
**53 reads used column names that don't exist** (`pr_url` 31, `github_pr_url` 22). Agents guess the schema.
→ `ticket pr <number> --url <url> [--state open|merged|closed]`.

### 6. Agent run state  ·  ~75 `json_extract(agent_run_json, …)` + 35 whole-blob reads
→ `ticket agent-run <number>` printing the parsed JSON (or one `--path`).

### 7. Safety ritual around every write  ·  349 `.backup`, 384 `PRAGMA integrity_check`
This ritual is required by CLAUDE.md because raw SQL can corrupt rows. Once writes go through validated API calls inside a transaction, it becomes the API's job, and it doesn't need to happen per agent session.
→ Built in: `BEGIN IMMEDIATE`, then validate, write, commit. Optionally, keep a rolling backup inside the API instead of in each agent's scratchpad.

### 8. Schema discovery  ·  224 probes
`PRAGMA table_info(tickets)` appears 89+22 times. Agents read the schema because they have no contract.
→ Goes away once patterns 1–6 exist. `ticket get --fields` validates names against a whitelist and lists the valid ones on error.

### 9. Ticket creation  ·  8 INSERTs
`INSERT … SELECT …, max(number)+1 …` can race with the app.
→ `ticket create --title t [--lane] [--description-file] [--labels]`, through `StateRepository.createTicket` (`Omit<Ticket, 'number'>`: the repository assigns the number).

### 10. Test-instance seeding  ·  ~100 queries on user_paths / workflows / projects
`DELETE FROM user_paths WHERE kind='scan'` + `INSERT … ('local','scan','<scratch>/projects')` is repeated about 20 times, with failed attempts (`user_id NOT NULL`, wrong `user_id`). Fixture tickets are added through raw INSERT.
→ This belongs to `scripts/test-app.mjs`, not the ticket API: add `--scan-dir` and `--seed-tickets` flags there.

## Recommended shape

- **CLI first**: `bun run pt <command>` (`scripts/pt.mjs`). This follows the `scripts/set-ticket-version.mjs` precedent: node:sqlite, `LIVE_DB` from `scripts/lib/live-data.mjs`, `--db` override.
- **Reuse StateRepository**: `createTicket`, `updateTicket` and `deleteTicket` already exist and only tests call them. The CLI is a thin argument parser over them, so lane/field validation lives in one place.
  - Missing piece: a guarded move. `updateTicket` merges with no compare-and-set. The guard pattern already exists privately in `moveReleasedTickets` (`WHERE … AND lane_id = ?` + `changes` check), so extract it.
  - `docs/storage-seam.md` lists a `moveTicket` method that doesn't exist. Fix that doc as part of the work.
- **Not HTTP for v1**: agents run in shells, and the web server's `/api/invoke` is per-browser-tab state sync. Each CLI command maps 1:1 onto a future authenticated endpoint (multi-user cloud direction), so the command surface is the contract.
- **Logging**: the CLI can append each write to `docs/dbQueryList.md` itself, or the log requirement can be dropped for API calls. Writing those log entries is a large share of the current agent effort.

## MVP order (by query volume removed)

1. `ticket get` + `lanes list`: removes ~650 reads
2. `ticket move`: removes ~400 statements plus the guard/verify boilerplate
3. `ticket update` (+ atomic `--to`): removes ~180 UPDATEs and the readfile/BLOB footgun
4. `ticket pr`, `ticket agent-run`
5. `ticket create`; test-app seeding flags

Leave out for now: generic query passthrough, swim_lane/workflow editing (16 + ~10 writes, almost all test setup).
