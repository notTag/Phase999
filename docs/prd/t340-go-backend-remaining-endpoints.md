# PRD: #340 Go backend 4/6, remaining endpoints and change stream

> **Do not start development until #339 is merged into `main`.** Order: #338 → #339 → #340 → #341 → #342. On 2026-12-28 neither #338 nor #339 had code and there was no `server/` folder. If `server/` is missing or `routes.go` has no E1–E9, stop, change nothing and tell the orchestrator. After #339 merges, bring this branch up to `main` first.

## What we're building
The other 35 endpoints of the Go API (E10–E44 in section 6 of `docs/api/db-query-audit.md`): lane edits, releases, state, the change stream, projects, settings, workflows, both stores and metrics.

## Who it's for
- **#341**, which switches the app to these endpoints
- **The app's user**, later: an open window shows another client's change within a second. Nothing changes for them in this slice.

## What it solves
After #339 the API covers tickets and lane lists only. The app also edits lanes, swaps workflows, publishes to the stores and loads whole boards, so it can't run on the API yet.

## Order of work
1. **Fingerprints** (below). If these don't match, the stores can't work.
2. Lanes, releases, projects, settings, metrics (E10–E14, E18–E20, E43–E44)
3. State and change stream (E15–E17)
4. Workflows (E21–E26)
5. Stores (E27–E42)

If the PR gets too big to review, put step 5 in a second PR on this ticket. The ticket is done when both are merged.

## Rules for every endpoint
- **Reference:** `electron/storage/stateRepository.ts`. Same checks, same order of checks, same error text. Error codes are those in the #335 PRD.
- **JSON shapes** are the app's own types (`Phase999State`, `SwimLane`, `WorkflowSummary`, `LaneStoreEntry` and so on), with absent fields left out, so #341 needs no mapping.
- **Results:** a write returns the row it changed. Where `StateRepository` returns the whole state (E16 and the workflow and store writes), the endpoint returns only the affected entry, or 204, and the app then calls E15.
- **One writer at a time.** SQLite runs writes one after another, and the ported logic relies on it. Every E10–E42 write takes one Postgres advisory lock at the start of its transaction, then the project rows it touches in path order. E16 also locks each ticket row before merging. Per-board locks can come later if this is ever slow.
- **Text matches SQLite:** timestamps are UTC with milliseconds and `Z`. Name checks fold ASCII case only. Null sorts first in ascending order.
- **Stored lane JSON** is parsed without losing unknown keys or number precision.

### Workflow lock
The audit's table left out a few endpoints. Complete list, read from the code:

| When the workflow is locked | Endpoints |
|---|---|
| Refuse with 409 | E10–E13, E25, E26, E31, E40; E24 for a rename; E32 and E41 with `force` |
| Skip quietly | E16 skips that board's lane changes and saves the rest; E32 and E41 without `force` |
| Not checked | E14, E19, E20, E22, E23, E28–E30, E36, E37, E39; E24 for lock and unlock |

## Fingerprints
Linked lanes and workflows hold a SHA-256 made by `sharedLanesFingerprint`. If Go's differs, they look edited and stop updating.

- **Escaping:** write JSON strings as `JSON.stringify` does. `<`, `>`, `&`, U+2028 and U+2029 stay as they are. `SetEscapeHTML(false)` fixes only the first three.
- **Order:** column names sorted by byte. Checked against today's columns: this gives the same order as the app's `localeCompare`.
- **Old column:** keep the blank `default_agent_orchestrator_prompt` that the hash includes.
- **The dropped column.** The live SQLite file has a leftover `swim_lanes.auto_run_json`, null in every row, that #338's migration drops. The app hashes every column it reads, so existing fingerprints include it. On a copy of the live database, 2 of 6 linked workflows matched their fingerprint with the column and 0 without it. The other 4 already differ from what is in the store. So in Go:
	- New fingerprints leave the column out
	- "Is this unedited?" accepts the stored fingerprint if it matches the lanes as stored, with the column left out, or with it null in every lane
	- Comparing live lanes with a workflow's stored lanes (`sameLaneRows`) ignores that column when it is null
- **Test:** a script writes a JSON file of lanes, prompts and the fingerprints TypeScript makes for them. The file is committed, and both a `bun` test and a Go test check against it. It covers the five characters above, quotes, backslashes, control characters, emoji, empty prompts, several lanes, and lanes with and without `auto_run_json`. `sharedLanesFingerprint` is private today, so export it. No other app code changes.

## Lanes and releases
- **E10** adds at the end and refuses an id already on the board. **E11** creates the `unassigned` row if it is missing. **E12** keeps unlisted lanes after the listed ones.
- E10–E13, and E16 when it changes lanes, save the active workflow's copy in the same transaction.
- **E14** takes `project`, `ticketIds` and `version`. It moves tickets from `in-dev` to `in-production` with #339's landing step, so no old next lane is left and a conditional rule is kept. One ticket out of place means none move, with today's message.

## State (E15, E16)
- **E15** returns what `peekState` returns, read in one read-only snapshot. `?fields=scanDirectories` returns only that list, for `scanDirectories()`. A missing or empty database gives empty lists: the server adds no seed data. The default orchestrator prompt comes from settings, and is left out if the app hasn't saved it.
- **E16** takes only what changed:
	- `projects`: rows to save, paths to delete
	- `boards`, by project: lanes to save with their position, lane ids to delete, tickets to save, ticket ids to delete
	- `scanDirectories`, `hiddenPaths`, `thirdPartyPaths`: added and removed
	- `settings`: key and value
- Each saved ticket is the whole ticket plus the names of its changed fields. If the row exists, only those fields are written, so another client's edit to a different field survives. If not, the whole ticket is inserted, with the next free number if its own is taken. This is `writeTicketRow` today.
- One bad row fails the whole request with 400, names the row, and writes nothing.

## Change stream (E17)
- Server-Sent Events. Every write, including #339's E3–E8, calls `pg_notify` in its own transaction, so a rollback sends nothing.
- An event carries the project path and the client id, nothing else. Clients send their id in an `X-Client-Id` header on writes and ignore events with it. If the payload would pass Postgres's 8,000-byte limit, or many projects changed, the path is left out, meaning "reload".
- The first event is `ready`, sent once the server is listening. The client then loads state, so nothing falls in the gap.
- One Postgres listening connection per server. If it drops, the server closes every stream, and clients reconnect and reload.
- A comment line every 15 seconds keeps the connection open. A client that can't keep up is disconnected instead of slowing the others.
- Rows changed directly in Postgres send no event. Agents use the CLI.

## Projects, settings, metrics
- **E19** takes any of: notes, priority, status, agent rules, orchestrator rules, standing answers, Lead prompt, Lead settings, default workflow. Standing answers are trimmed as `keptStandingAnswers` does. Other project fields are refused; the scanner's go through E16.
- **E20** reads and writes one setting for the current user. A missing key is 404.
- **E43** and **E44** skip archived projects and ones the user isn't a member of. The caller sends the four start dates, so the server never guesses a time zone.

## Workflows (E21–E26)
- **E21** creates nothing. `lanes=full` adds each workflow's whole lanes.
- **E22** has three modes: empty, clone and default (`ensureWorkflow`). For a clone, the app reads the lanes, copies the prompt files, then sends one entry per lane: the new paths, or null if there was nothing to copy. If those lanes aren't exactly the board's lanes, 409. Otherwise a lane added in between would share its source's files.
- **E23** keeps each lane's machine settings on a swap and does nothing if the workflow is already active.
- **E25** refuses the last workflow, and moves tickets whose lane no longer exists in any workflow to `unassigned`.
- **E26** on a workflow that isn't live accepts only the five prompt fields in `HELD_LANE_TEXT_COLUMNS`.

## Stores (E27–E42)

### One call
- **Publish (E28, E36):** the app sends the prompt text of every lane being published. A missing or extra lane is 409. An update waiting in the store is refused, as today.
- **Restore a lane version (E30):** changes only the store. The app then runs E32 for the lanes with an update, as today.
- **Delete (E29, E37):** unlinks every copy, including lanes held in workflows that aren't active.
- **Updates (E34, E42):** return lane ids or workflow ids per board, not just boards, because E32 and E41 work on one at a time.

### Two calls: E31, E32, E39, E40, E41
The app writes the prompt files, and what it reads back can differ from what was published: an app-written file is kept when the published prompt is empty, and a clashing lane gets its own folder (#351).

1. **Prepare.** The server runs every check and changes nothing. It returns the lanes to write, their prompt text, the lanes being replaced, the workflow name and a `revision`.
2. The app writes the files and reads them back.
3. **Save.** Same request, plus `revision`, the text read back for every lane, and any new paths. In one transaction the server works out step 1 again, compares revisions, and saves lanes, paths, fingerprint and store version.
4. Different revision: 409, nothing saved, and the app restores its files as `withPromptFiles` does.

- `revision` is a hash of everything the save depends on: the store entry or version, the board's lanes, the workflow row, its lock and which workflow is active. This replaces the ticket's idea of sending `updated_at`, which would miss a change on the board.
- **Local edits:** E32, E40 and E41 also send the prompt text from before any file was written, in both calls. E40 refuses if there are unpublished edits. E32 and E41 without `force` return `skipped` with a reason (`locked`, `up-to-date` or `edited`), and the app writes no files. `force` skips this check.
- **E41** updates one workflow. Today one transaction covers all of a board's workflows. Now one failing no longer undoes the others, which is how lanes already work.
- A copy of an old version (E31 and E39 with a version) stays unlinked.

## Acceptance criteria
- [ ] Development started after #339 merged, on a branch that includes it
- [ ] Every public `StateRepository` method the app calls has an endpoint, `peekState` and `scanDirectories` included
- [ ] E15 on a migrated SQLite file returns the same state as `peekState` on that file
- [ ] A write from another client reaches an open stream within 1 second, with the writer's client id; a rolled-back write sends nothing
- [ ] Losing the Postgres listening connection closes open streams
- [ ] A set of changes with one bad row writes nothing
- [ ] Two clients changing different fields of one ticket through E16 both keep their change
- [ ] Go and TypeScript make the same fingerprint for every case in the shared file
- [ ] An unedited linked workflow migrated from a file with `auto_run_json` does not show as edited
- [ ] A store add or update that needs a separate prompt folder saves the new paths, and the lane does not show as edited afterwards
- [ ] A prepare call changes nothing
- [ ] A store entry or board that changes between the two calls returns 409 and changes nothing
- [ ] An update without `force` leaves a lane or workflow with local edits alone and says why
- [ ] A clone whose lanes changed after the copy returns 409
- [ ] Every lane, workflow and store write follows the lock table above
- [ ] A released ticket has no old next lane left, and one ticket out of place moves none
- [ ] Every new endpoint has a test, and requests without the token get 401
- [ ] `bun run test`, `bun run typecheck` and `go test ./...` pass, with Postgres in Docker

## Out of scope
- E45 (project members), which waits for multi-user
- App and prompt changes (#341, #342), except the fingerprint export
- The SQLite release bug (#344), which should land before #341
- CLI commands for these endpoints
- Changes to #338's migration

## Risks
- **Two copies of the rules** until SQLite is dropped. The shared fingerprint file and the E15 comparison catch drift now; #341 runs the same storage tests on both.
- **Size.** This is the largest slice, hence the order of work and the option of a second PR.

## Design
Not needed. Server only: nothing the user sees or interacts with changes.

## Branch / worktree
- Branch: `t340-go-backend-4`
- Worktree: `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t340`

## Open questions
None
