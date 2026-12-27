# PRD — Ticket #329: Agent-facing ticket CLI (`pt`)

Branch: `t329-review-the-dbquerylist`
Worktree: `/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t329`
Findings: `docs/research/t329-db-query-patterns.md`

## What
A command-line API, `pt`, that replaces the raw `sqlite3` statements agents write to read, edit, move and create tickets. No UI, so no Design lane.

## Who
Swimlane agents and orchestrators. Secondary: the user, from a shell.

## Problem
- About 2,943 logged statements across about 90 sessions express roughly 8 intents, each rewritten by hand
- Agents guess the schema: 224 probes, 53 reads of columns that don't exist
- Every write carries rules the agent must remember: guard on the old lane, clear `move_to_lane_id`, ms ISO `updated_at`, `CAST(readfile() AS TEXT)`, backup, integrity check
- Raw moves clear only `move_to_lane_id`. The app's own completion move also clears `readyLaneId` and lands `nextLaneRules` (`src/shared/moveRules.ts`, `completionMoves`)

## How it works

Run as `bun run pt <command>` in this repo, or `node <main checkout>/scripts/pt.mjs <command>` from any other repo.

| Command | Behavior |
|---|---|
| `ticket get <n> [--fields a,b]` | Default: summary (number, id, title, lane id + name, next lane, branch, worktree, PR url + state, full auto, updatedAt). `--fields` picks any `Ticket` field, e.g. `description` |
| `lanes list` | id, name, position, in board order |
| `ticket move <n> --to <lane> [--from <lane>]` | Guarded move |
| `ticket update <n> [--description-file f \| --append-description-file f] [--branch b] [--worktree p] [--labels a,b] [--images-file f] [--next-lane <lane>] [--to <lane> [--from <lane>]]` | Field writes, atomic with the optional move |
| `ticket pr <n> --url <url> [--state open\|draft\|merged\|closed]` | Sets the PR link |
| `ticket agent-run <n> [--path a.b]` | Parsed agent run, or one value in it |
| `ticket create --title <t> [--lane <lane>] [--description-file f] [--labels a,b]` | Repository assigns the number |

Global options:
- `--project <path>`: defaults to the main checkout of the caller's repo (`mainCheckoutPath` in `set-ticket-version.mjs`; move it to `scripts/lib/`)
- `--user-data <dir>`: defaults to `PROJECT999_USER_DATA` when set, else the live app's folder. This replaces the precedent's `--db`, because `StateRepository` takes a folder

Contract:
- Success: JSON on stdout, exit 0. Writes print the ticket summary, moves add `from` and `to`
- Failure: one-line reason on stderr, exit 1, nothing written
- `<lane>` matches an id first, then a name (case-insensitive). Ids win because they can mislead: `in-dev` is the lane named "Release". Unknown or ambiguous lane: fail and list the board's lanes
- `unassigned` is valid even though it can have no row
- Unknown field, missing ticket, missing file, unknown flag, or nothing to update: fail. Unknown field lists the valid ones

Rules:
- **Move**: read and write in one `BEGIN IMMEDIATE`. With `--from`, fail if the ticket has left that lane. Without it, move from wherever the ticket is. Moving to the current lane fails
- **Landing**: same field changes as the app's completion move. Export and reuse `conditionalNextLaneRules`; don't copy it
- **`--next-lane` with `--to`**: rejected, since the move clears it
- **PR**: a different `--url` without `--state` clears the old state and merged date, so a reopened ticket doesn't show the previous PR as merged
- **Clearing**: an empty string clears `--branch`, `--worktree`, `--labels` and `--next-lane`. `--labels` replaces the whole list
- **Images**: `--images-file` is a JSON array of absolute paths that must exist inside the app's `attachments` folder, because the app shows nothing from outside it. Copying files into attachments stays with the caller
- **Create**: `--lane` defaults to `unassigned`. The ticket inherits the lane's Full auto, as in the app

## Technical notes (checked 2026-12-27)

1. **Loading the TypeScript repository.** A plain `.mjs` import of `stateRepository.ts` fails, because its imports end in `.js`. A `registerHooks` resolver from `node:module` that retries `.js` as `.ts` fixes it: the spike loaded the repository in Node 22.23.1 and updated a ticket on a DB copy, about 0.6 s in total. It needed no build and no `node_modules`, so it works in a fresh worktree. Bun can't run it (no `node:sqlite`), so the script entry calls `node`, like `set-version`.
2. **Do not run migrations from the CLI.** The `StateRepository` constructor migrates and backfills whatever it opens, so a CLI run from a feature branch would upgrade the live DB ahead of the installed app. Add a constructor option that skips the migration transaction. Keep `busy_timeout`, `foreign_keys` and `snapshotIfStale`; the daily snapshot is what replaces the per-session backup.
3. **Schema mismatch.** Compare the stored version with `SCHEMA_VERSION` (12 today). DB older than the code: refuse. DB newer than the code (stale worktree): allow reads, refuse writes, and tell the caller to run the main checkout's script.
4. **Missing database.** Check that the file exists before opening; the constructor would create one.
5. **New method** `StateRepository.moveTicket(id, { toLaneId, fromLaneId?, patch? })`, one transaction for guard, field patch and landing. The guard is a lane check after the write lock is taken. This changes the ticket's original plan to extract it from `moveReleasedTickets`: that method is a multi-ticket, all-or-nothing release write and stays as is.
6. **Append** must read the current description inside the write transaction. Let the patch be a function of the current ticket.
7. The app notices CLI writes through its existing `data_version` poll. No app change.

## Files
- `scripts/pt.mjs` (new), `scripts/pt.test.mjs` (new), `scripts/lib/` (shared project-path helper, TS resolver)
- `electron/storage/stateRepository.ts` + tests: `moveTicket`, no-migration option
- `src/shared/moveRules.ts`: export the landing helper
- `package.json`: `pt` script
- `docs/storage-seam.md`: list `moveTicket` and the CLI as a caller, and correct the stale "only tests call them" list
- `README.md`: command reference

## Acceptance criteria
- [ ] Every command above works against a DB copy and follows the output and exit-code contract
- [ ] `move --from` on a ticket that has left the lane exits 1 and changes no row
- [ ] A move clears `moveToLaneId` and `readyLaneId`, lands `nextLaneRules`, stamps `updatedAt`, and records a lane visit
- [ ] `update` with fields and `--to` is all-or-nothing
- [ ] Descriptions are stored as TEXT (`typeof` check)
- [ ] The same ticket number in another project is never touched
- [ ] Opening a DB with an older schema fails and leaves its schema unchanged
- [ ] Two concurrent creates get different numbers
- [ ] The CLI runs in a worktree with no `node_modules` and no build
- [ ] `docs/storage-seam.md` matches the code

## Out of scope
- HTTP API. Each command maps 1:1 to a future authenticated endpoint
- SQL passthrough; lane, workflow and project editing; ticket delete
- Seeding flags for `scripts/test-app.mjs` (separate ticket)
- Pointing CLAUDE.md, lane prompts and the routing SQL in `src/shared/agents.ts` at the CLI (follow-up once it ships)

## Success measure
After the follow-up, new `docs/dbQueryList.md` entries contain no hand-written ticket reads, moves or field writes.

## Open questions
None. Defaults taken: CLI before HTTP; the CLI does not log its writes to `docs/dbQueryList.md`.
