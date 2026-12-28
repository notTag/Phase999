# PRD — Ticket #339: Ticket and lane endpoints, agent CLI on the API

Slice 3 of 6 of #335. Parent PRD: `docs/prd/t335-go-backend-api.md`. Endpoint list: section 6 of `docs/api/db-query-audit.md`.

## Before starting
**Development must not start until #338 is merged.** The order is #338 → #339 → #340 → #341 → #342.
1. Check that #338's pull request is merged and `server/` exists on `origin/main`.
2. If not, write no code. Leave the ticket where it is and tell your orchestrator it is waiting for #338.
3. If so, merge `origin/main` into this branch, then start.

## What
Nine HTTP endpoints for tickets and lanes (E1–E9) in the Go server, and a command-line client in the same binary that agents will use in place of raw `sqlite3`.

## Who
- **Ticket agents and orchestrators:** they read, search, edit and move tickets with one command.
- **Later slices:** #340 reuses the landing step for releases, #341 puts the app on these endpoints, #342 puts the commands in prompts.
- **The app's user:** no change yet. The app and `bun run pt` stay on SQLite.

## Problem
- Agents rewrite the same lookups each session and guess column names.
- The move rules live in prompts, so an agent can forget one and leave a stale next lane.
- `pt` fixed part of this, but only on SQLite. It can't list or search tickets, tick a checklist, set a title or guard a next-lane write.

## How it should work

### Endpoints
| Id | Route | Behavior |
|---|---|---|
| E1 | `GET /v1/tickets` | `project` is required. Filters: `number`, `numbers`, `lane`, `watchLane`, `search`. Also `fields` and `limit` |
| E2 | `GET /v1/tickets/{id}` | One ticket with its parsed run and lane visits |
| E3 | `POST /v1/tickets` | Creates a ticket. The server picks the number. A number in the body is refused |
| E4 | `PATCH /v1/tickets/{id}` | An edit (below), with an optional `from` guard |
| E5 | `POST /v1/tickets/{id}/move` | `to`, optional `from`, optional edit in the same transaction |
| E6 | `PUT /v1/tickets/{id}/next-lane` | Sets or clears the next lane, with an optional `from` guard |
| E7 | `DELETE /v1/tickets/{id}` | Deletes. A missing ticket also succeeds, as in the app |
| E8 | `POST /v1/tickets/version` | One version on many tickets of a project, all or nothing |
| E9 | `GET /v1/lanes` | A board's stored lanes in order, optional `id`. Never invents an `unassigned` row |

Tickets and lanes use the field names of `Ticket` and `SwimLane` in `src/shared/tickets.ts`. Absent values are left out of full objects and are `null` when named in `fields`.

**Listing (E1)**
- `watchLane` means tickets in that lane whose run was also started there. With `numbers` it returns both sets, like `watchedTicketsWhere`. All other filters narrow the result.
- Order is most recently updated first, then by number. `limit` applies after every filter; without it, everything is returned.
- `fields` also accepts one value inside the run, such as `agentRun.status` or `agentRun.tabTitle`. Orchestrators poll these, and the whole run includes its long output.
- A row with malformed JSON must not fail the list. Read `agentRun.laneId` in Go, not with a SQL cast.
- `search` treats `%`, `_` and `\` as plain characters and ignores the case of ASCII letters, as SQLite's `LIKE` does.

**An edit (E4 and E5)** can hold any of:
- plain fields; `null` clears one
- text to append to the description
- one checklist change: add an item, or mark items done or not done by position
- a pull request URL and optional state
- E4 only: a next lane. With a move it is refused, because the move clears it

The server works out everything that depends on the current value inside the transaction. The client never reads a value and sends it back.

`PATCH` accepts `laneId` as a plain field, because `StateRepository.updateTicket` does and #341 needs the same behavior. It applies no move rules, so the CLI never sends it.

### Rules
- **Move:** same checks and messages as `StateRepository.moveTicket`, then the same landing as `ticketLandedInLane`. Write the landing as one function that E14 (#340) can call.
- **Next lane:** the lane must be on the board, or `unassigned`. Setting one drops an unconditional `nextLaneRules` and keeps conditional ones.
- **`updatedAt`:** stamped unless the caller sends it, even as `null`.
- **New ticket:** takes `fullAuto` from its lane unless the caller sends it.
- **Pull request:** a different URL resets the state and merge time. State `merged` keeps or stamps the merge time; any other state clears it.
- **Assignee:** an unknown `assigneeId` gets a `users` row first, as today.
- **Missing lane:** return the stored `laneId` unchanged.
- **Not editable:** `id`, `number`, `createdAt`, `laneVisits`. These and unknown names return 400 with the list of valid names.

### Where Postgres differs from SQLite
SQLite allows one writer at a time, so today's code never sees two writes interleave. Postgres does not give that for free:
- **Edits and moves** lock the ticket row (`SELECT … FOR UPDATE`) before reading it. Without this, two appends lose one.
- **Moves** also lock the target lane row (`FOR KEY SHARE`), so it can't be deleted between the check and the write.
- **Creates** lock the project row before taking the next number.
- **E8** locks its tickets in id order, so two calls can't deadlock.

Go's defaults would also damage stored data:
- **Write only the columns that change.** `updateTicketRow` rewrites the whole row, which would replace malformed JSON that #338 migrated on purpose.
- **Keep unknown keys** inside `agentRun` and other JSON values.
- **Turn off HTML escaping** when encoding, or `<`, `>` and `&` in descriptions and stored JSON change.
- **Tell a missing key from `null`** in request bodies. One leaves the field alone, the other clears it.

### Errors
JSON with a stable code and a one-line message, as set in #338.

| Status | When |
|---|---|
| 400 | Bad JSON, unknown or read-only field, target lane not on the board, invalid version, checklist position out of range |
| 401 | Missing or wrong token |
| 404 | No such ticket or project. E8 names every missing number |
| 409 | `from` doesn't match, or the ticket is already in the target lane |

No failed request changes anything.

### CLI
Commands sit on the binary from #338. The contract is `pt`'s: JSON on stdout and exit 0, or one line on stderr and exit 1.

| Command | Options |
|---|---|
| `ticket get <n>` | `--fields` |
| `ticket list` | `--lane`, `--watch-lane`, `--numbers`, `--search`, `--fields`, `--limit` |
| `ticket create` | `--title`, `--lane`, `--description-file`, `--labels` |
| `ticket update <n>` | `pt`'s options, plus `--title`. `--from` works with any update, not only with `--to` |
| `ticket move <n>` | `--to`, `--from` |
| `ticket pr <n>` | `--url`, `--state`, plus `--to` and `--from` |
| `ticket agent-run <n>` | `--path` |
| `ticket checklist <n>` | Prints the list. One of `--add <text>`, `--done 1,3`, `--undone 2`, `--file <json>` changes it. Positions start at 1 |
| `ticket version <version> <n>…` | Accepts `v1.2.3`, `#12` and `12,13`, like `set-ticket-version.mjs`. Prints number, title, from and to for each ticket |
| `lanes list` | `--lane`, `--fields` |

- `ticket list` prints an array of the same summary `ticket get` prints. `lanes list` keeps its default output, including the added `unassigned` row.
- `--from` is wider than the ticket's gaps table asks, because audit row A15 guards plain edits by lane too.
- `--project` defaults to the main checkout, also from inside a worktree.
- `--user-data` picks the folder that holds the token file and attachments. Default: `PHASE999_USER_DATA`, then the live app's folder.
- The CLI connects to `127.0.0.1` on the port #338 configures. Choosing another URL is #341's job.
- The CLI only reads the token file; it never creates one. No token file, or no server: say which path or address failed and that the server must be running.
- The CLI turns lane names into ids, checks image files, and refuses `ticket create` on a board with no saved lanes. All other rules are the server's.

### `pt` stays on SQLite
`bun run pt` and `bun run set-version` don't change. Pointing them at Postgres now would send agents' writes where the board can't see them. #341's setting switches them.

Move the cases in `scripts/pt.test.mjs` into a shared suite that runs against either CLI; only setup and direct database checks differ. The Go run gets its own script and runs in the Go CI job, so `bun run test` still needs no Docker. With no Postgres it fails, not skips.

## Acceptance criteria
**Server**
- [ ] `routes.go` lists every endpoint; handlers contain no SQL; only the gateway imports `pgx`
- [ ] Every new endpoint has a test, and returns 401 without the token
- [ ] The token file is mode 0600
- [ ] A move clears `move_to_lane_id` and `ready_lane_id`, drops an unconditional next-lane rule, keeps a conditional one, and records a lane visit
- [ ] A wrong `from`, or a move to the current lane, returns 409 and changes nothing
- [ ] A move to a lane that isn't on the board fails and changes nothing; `unassigned` works without a row
- [ ] Two simultaneous creates on one board get different numbers
- [ ] Two simultaneous description appends both land
- [ ] Editing one field leaves malformed JSON in another column, and unknown keys in `agent_run_json`, as they were
- [ ] Text with `<`, `>`, `&`, quotes and emoji is stored and returned unchanged
- [ ] A ticket whose lane is missing comes back with its stored `lane_id`
- [ ] One malformed `agent_run_json` doesn't break `ticket list --watch-lane`

**CLI**
- [ ] The cases in `scripts/pt.test.mjs` pass against the Go CLI, and CI runs them
- [ ] Every agent ticket or lane query in the audit whose verdict is E1–E9 has a command, and every row in the ticket's gaps table has a test
- [ ] `ticket version` with one unknown number changes nothing and names it
- [ ] The token never appears in output, errors, logs or arguments
- [ ] `bun run pt` still reads and writes SQLite

**Checks**
- [ ] `bun run test`, `bun run typecheck` and `go test ./...` pass, with Postgres in Docker
- [ ] No test touches the live database or the real token file

## Out of scope
- Releases (E14), lane edits, state, workflows, stores and the change stream (#340)
- The app's backend setting and pointing `pt` at the Go CLI (#341)
- Prompts, evals and `CLAUDE.md` text (#342)
- A CLI command to delete tickets. No agent query needs one
- Closing #14, #20 or #52. The ticket says what each still lacks

## Risks
- **Two copies of the rules**, in TypeScript and Go, until SQLite is dropped. The shared CLI suite is the guard.
- **#338 may differ from its plan.** Follow the merged code for names, ports and layout, not this document.

## Design
Not needed. This slice adds HTTP endpoints and a command-line tool; nothing in the app's UI changes.

## Branch / worktree
- Branch: `t339-go-backend-3`
- Worktree: `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t339`

## Open questions
None
