# PRD — Ticket #441: Store an agent start request and its refusal on a ticket

First of three: #418 acts on the request, #442 tells orchestrators how to write it. Branch `t441-store-an-agent`, worktree `.worktrees/t441`. Where this differs from the ticket text, the PRD wins.

## What we're building
Two optional ticket fields, a start request and a start refusal, in both ticket stores (SQLite and the API). With them come a claim that only one app window can win, a guarded way to save a refusal, and a ticket CLI option that writes a request.

Nothing in the app reads the fields yet, and nothing starts an agent.

## Who it's for
- #418, which claims requests and saves refusals
- #442, which puts the write command in the orchestrator prompt
- Lane orchestrators, once both have shipped

## Problem it solves
An orchestrator that sees a ticket without an agent can only ask the user to start it. It can reach the ticket store but not the app window, so the store has to carry the request one way and the reason for a refusal back.

## How it should work

### 1. The fields

| Field | Column (both stores) | Value |
|---|---|---|
| `startRequest` | `start_request_json` | `{ "id": "<unique id>", "laneId": "<expected lane>" }` |
| `startRefusal` | `start_refusal_json` | `{ "id": "<the request's id>", "laneId": "<the request's lane>", "reason": "<text>" }` |

- Both columns are nullable text with no default. In Postgres they use `COLLATE "C"`, like their neighbours
- A refusal is the claimed request plus a reason. The lane shows that a refusal is from an earlier lane after the ticket moves, and the id shows which request it answers. A move clears neither field, because agents also move tickets with `sqlite3`, which skips the app's code
- `id`, `laneId` and `reason` must be text that isn't blank. App code and both CLIs refuse anything else
- On read, a value that isn't valid JSON or lacks one of these reads as none. Extra keys are dropped
- Nothing checks `laneId` against the board or the ticket's lane. #418 does that. The CLI does resolve the lane name it is given

### 2. The rules

| Action | Effect | When it doesn't apply |
|---|---|---|
| Write a request | Replaces any waiting request and clears the refusal | — |
| Claim request `id` | Clears the request and any refusal | The waiting request has another id, there is none, or the ticket is gone: changes nothing, returns `null` |
| Save a refusal | Stores it | A request is waiting, or the ticket is gone: changes nothing, returns `null` |
| Clear either field | Send `null`, as for other fields | — |

Each check and its write happen in one transaction. That is enough for the claim: SQLite uses `BEGIN IMMEDIATE`, and the server locks the ticket row.

Known limit: if a second request is written and claimed before the first one's refusal is saved, that late refusal is stored. Its id shows which request it answers.

### 3. App
- `src/shared/tickets.ts`: the `StartRequest` and `StartRefusal` types, the two `Ticket` fields, and one validity check for each. `rowMappers.ts` and `ipcValidators.ts` both use those checks
- `StateRepository`: `claimStartRequest(id, requestId)` and `saveStartRefusal(id, refusal)`, each returning `Ticket | null`. Follow `settleTicketWait`, including the baseline patch
- "A new request clears the refusal" belongs where `updateTicket` and `moveTicket` meet, so a CLI edit with `--to` gets it too. Both already go through `patchFor`
- `apiStorage.ts`: the same two methods as a `PATCH` with the guard below. A 409 or a 404 gives `null`
- Pass both through `storage.ts`, `ipcHandlers.ts`, `preload.cts`, `bridgeApi.ts`, `phase999Api.ts`, `webBridge.ts` and `projectsApiMock.ts`. The store action that calls them is #418's
- `cloneTicketOnBoard` (`src/shared/board.ts`) leaves both fields out. A clone would otherwise carry a live request, and #418 would start an agent for it

### 4. Server
- `fields.go`, `codecs.go`: both fields, with the same checks as the app
- One new guard on `PATCH /v1/tickets/{id}`: `fromStartRequest`. It names the request id that must be waiting, or `null` for none. A mismatch is a 409 and changes nothing
	- Claim: `{"startRequest": null, "startRefusal": null, "fromStartRequest": "<id>"}`
	- Refusal: `{"startRefusal": {…}, "fromStartRequest": null}`
	- `null` is a real value here, so a missing guard and a `null` guard have to be told apart
- A change that sets a request also clears the refusal, in `EditTicket` and `MoveTicket` alike. `changeTicket` is where they meet

### 5. Schema: version 13 to 14
- SQLite: `SCHEMA_VERSION`, the `CREATE TABLE`, and `ADDED_COLUMNS`
- Postgres: `schema.sql`, `CurrentSchemaVersion` and an upgrade step. `requireCurrentVersion` returns after the 12 to 13 step today, so a version 12 database has to run both steps and end at 14
- Fixtures: `server/testdata/sqlite-schema.sql`, `state-seed.sql` and `state.json`
- In `schema_test.go`, "newer version" uses 14 and has to become 15
- The app and the server refuse to connect when their versions differ, so they have to be updated together, as with #392

### 6. Ticket CLI
Same option and output in `scripts/lib/ticket-cli.mjs` and `server/internal/cli/`:
- `ticket update <n> --request-start <lane>`: an id or a name. The CLI makes the request id. An empty string clears the request
- It can be combined with the other update options, including `--to`
- Not on `ticket create`
- The default output of `ticket get`, and every command that prints the same summary, adds `startRequest` and `startRefusal`, or `null`
- `--fields startRequest,startRefusal` works too, also on `ticket list`
- No CLI option writes a refusal. Only the app does

### 7. The `sqlite3` statement
For the PR description, so #442 can copy it. Tried on a throwaway database: a ticket in another lane isn't changed and prints nothing, and asking twice gives two ids.

```sql
UPDATE tickets
SET start_request_json = json_object('id', lower(hex(randomblob(16))), 'laneId', lane_id),
    start_refusal_json = NULL,
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE id = '<ticket id>' AND lane_id = '<lane id>'
RETURNING number, start_request_json;
```

## Acceptance criteria
- [ ] An existing SQLite board, and Postgres at version 12 or 13, get the fields and keep their data
- [ ] A request and a refusal can be written, read and cleared on both stores
- [ ] Two claims of the same request: one gets the ticket, the other `null`, and nothing else changes
- [ ] Two requests for the same lane count as two: claiming the first leaves the second in place
- [ ] A new request clears the earlier refusal, also when written together with a move
- [ ] A claim clears any refusal
- [ ] A refusal saved while a newer request waits changes nothing
- [ ] A claim or a refusal for a deleted ticket returns `null`
- [ ] The app sees a request written from outside on its next refresh, and saving another field of that ticket keeps it
- [ ] A request or refusal that is malformed in SQLite reads as none, and the board still loads
- [ ] The API and the IPC handlers refuse a request without an id or lane, and a refusal without a reason
- [ ] Moving a SQLite board to the API keeps both fields
- [ ] A cloned ticket has neither field
- [ ] Both CLIs write and clear a request, refuse an unknown lane, and show both fields in the default `ticket get` output
- [ ] The statement above works against the real schema, and the app reads its request
- [ ] Typecheck, the app tests and the server tests pass

## Tests
- `electron/storage/startRequests.test.ts`, on the pattern of `ticketWaits.test.ts`: the rules in section 2, malformed values, a stale window saving another field, and the `sqlite3` statement
- `apiStorage.api.test.ts`: two clients claim one request, and a refusal loses to a newer request
- `server/internal/api/`: the guard with an id, with `null` and missing, and each refused shape
- `schema_test.go`: upgrades from 12 and from 13. `migration_test.go`: both fields survive the move
- `scripts/ticket-cli-suite.mjs`: runs against both CLIs
- Clone: neither field is copied

## Watch out for
- `updateTicketRow` and `insertTicketRow` list their columns by hand, in the same order as `ticketValues`
- Don't open this branch's app on the live database before release. It would raise it to version 14, and the installed app's `pt` then refuses to write. Use `bun run test-app --ticket 441`

## Docs
`feature-map.md`, and the README's CLI section with the new option.

## Out of scope
- Starting an agent from a request, and every check before it (#418)
- The orchestrator prompt (#442)
- Showing either field in the app
- Clearing a refusal when an agent starts some other way. #418 can do that with a normal update

## Dependencies
None. #418 waits for this ticket, and #442 waits for #418.

## Design
Not needed: nothing is shown in the app.

## Open questions
None.
