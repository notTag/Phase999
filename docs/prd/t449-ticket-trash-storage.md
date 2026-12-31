# PRD — Ticket #449: Keep deleted tickets in a trash in both ticket stores

Storage half of the trash; #357 builds the screen and waits for this. Branch `t449-keep-deleted-tickets`, worktree `.worktrees/t449`. Written from the code at `ecfb6e42`. Where this differs from the ticket text, the PRD wins.

## What we're building
Deleting a ticket moves it to its project's trash instead of destroying it, in both ticket stores: SQLite and the API (Postgres). The stores also get three operations: list a trash, restore a ticket, and delete trashed tickets forever.

Nothing in the app opens the trash yet.

## Who it's for
- #357, which calls the three operations
- Anyone who deletes a ticket between this release and #357's: the ticket is kept

## Problem it solves
A delete removes the row, the lane history and the attachments for good. Neither store has anywhere to keep them, so #357 has nothing to restore from.

## How it should work

### 1. The trash table
`trashed_tickets`, the same columns in both stores:

| Column | Value |
|---|---|
| `id` | Primary key, the ticket's id |
| `project_path` | Foreign key to `projects`, `ON DELETE CASCADE` |
| `number`, `title`, `lane_id` | As at the delete, for the list and the number check |
| `lane_name` | The lane's name at the delete. Null when the lane was already in no workflow |
| `deleted_at` | UTC, same format as the other timestamps |
| `ticket_json` | The whole `tickets` row as an object, keyed by column name |
| `lane_visits_json` | The ticket's `ticket_lane_visits` rows in order (`entered_at`, then `id`), without ids |

- Read `ticket_json` from the row itself (`SELECT *`), not from the `Ticket` type. The type leaves out `closed_at` and `move_on_complete`, and a column added later (#450) is then kept without touching the trash
- `(project_path, number)` is **not** unique: a raw `sqlite3` insert can take a trashed number and then be deleted too
- Index on `(project_path, deleted_at)`

### 2. Deleting
- One transaction: save the row and its visits to the trash, then delete the ticket. The visits have to be read first: the foreign key removes them with the ticket on both stores
- Every delete path goes through it: `deleteTicketRow` in the app, which `deleteTicket` and `writeTicketChanges` share, and on the server both `DeleteTicket` and the state save's `tx.Delete` on `tickets`
- `lane_name`: the live lane, else the lane in a stored workflow, else null. No status uses `UNASSIGNED_LANE_NAME`
- A ticket that is already gone or trashed: succeeds and changes nothing
- `ticket:delete` no longer removes the attachment folder

### 3. Restoring
One transaction, in this order. The order was tried on a throwaway SQLite database with the real triggers: the original dates survive, and a gone lane ends as described.

1. Insert the ticket from `ticket_json` with its original lane. The insert triggers add a visit and maybe a closed date
2. Replace its visits with the saved ones, in order
3. Set `closed_at` (rules below)
4. If the lane is gone, update `lane_id` to `unassigned`. The move triggers then close the open visit, start the No status visit, and clear the closed date and lane position
5. Set `restored_at`, and clear `start_request_json` and `start_refusal_json`
6. Delete the trash row

**Rules**
- **Columns:** one missing from `ticket_json` (added since the delete) gets its default; one the table no longer has is ignored
- **Lane gone** means it is in neither the live lanes nor any stored workflow of the board. `moveOrphanedTicketsToNoStatus` and its twin in `workflows.go` already work this out: share that check
- **`restored_at`** must equal the `entered_at` of the new No status visit when the lane was gone. The trigger takes its own time, so a time taken earlier in code can fall before it, and #357 would not see the ticket as parked. Read the visit's time back, or write one time to both
- **Number:** taken means a row in `tickets` has it. Then use the next free one
- **`closed_at`** when the lane is kept: the saved value, made to fit the lane as it is now, like `replaceLiveLanes` does. Live closing lane: the saved value, else `updated_at`, else `created_at`. Live lane that doesn't close: null. Lane not live: the saved value
- **`updated_at`** stays as it was
- **Assignee** with no `users` row: add one, as other ticket writes do
- **Questions** (#450): the delete marks the ticket's open ones over, and a restore leaves them as they are. A new number is written to their `ticket_number` too
- Any failure leaves the ticket in the trash, unchanged

**Result**

| Field | When |
|---|---|
| `ticket` | Always, with its lane visits |
| `goneLaneName` | The lane existed at the delete and is gone now |
| `previousNumber` | The number had to change |

`null` when the ticket isn't in that project's trash, so of two restores at once one gets the ticket and the other gets `null`.

A ticket whose lane was already gone at the delete returns to No status without `goneLaneName`: the board showed it there before.

### 4. Delete forever and Empty trash
- One operation for both: it takes ticket ids and returns the ids it removed. #357 passes one id, or the ids it listed
- It only touches the trash. An id on the board, or nowhere, is skipped and not returned
- All rows go in one transaction, or none do
- `ipcHandlers.ts` then removes the attachment folder of each **returned** id, never of a skipped one: that ticket may have been restored in another window. A folder that can't be removed is logged, as today
- API mode: only the folder on this Mac can be removed

### 5. Numbers and ids
- The next number is one above the highest in `tickets` and `trashed_tickets` together: `nextTicketNumber` in the app, `NextTicketNumber` on the server
- The "is this number taken" checks for new tickets look at the trash too: `writeTicketRow`, and `isTicketNumberFree` in `statechanges.go`. The restore's own check looks only at `tickets`
- `createTicket` on both stores refuses an id that is in the trash
- A whole-state save skips a ticket that has no row but is in the trash: `writeTicketRow`, and `saveTicket` in `statechanges.go`. The rest of the save goes through

### 6. `restoredAt` on the ticket
- `tickets.restored_at`, nullable text, `restoredAt` on `Ticket`. #357 and other windows read it from the normal state read
- Only the restore writes it. Treat it like `laneVisits`: leave it out of creates, patches, state-save differences and `ticketValues`, and add it to the server's `readOnlyTicketFields` and the fields `savedTicketFields` leaves out. Otherwise the server refuses a state save that names it
- `cloneTicketOnBoard` drops it
- `ticket get --fields restoredAt` works in both CLIs; no command writes it

### 7. App
- `StateRepository` and `apiStorage.ts`, passed through `storage.ts`:
	- `listTrash(projectPath)`: `{ id, number, title, laneId, laneName, deletedAt }[]`, newest first. A null lane name reads as "No status"
	- `restoreTicket(projectPath, id)`
	- `deleteTrashedTickets(ids)`
- Restore leaves the baseline alone: a save built before the restore would otherwise trash the ticket again
- When the answer to deleting forever is lost, the app sends the delete again and returns the ids that have no ticket, so their attachment folders are still removed
- IPC `trash:list`, `trash:restore` and `trash:delete`, with their payloads checked, through every bridge file the ticket names. They have to work in the web build too
- `moveLegacyAttachmentPaths` also rewrites `images_json` inside `ticket_json`. Change only that value, not the whole text: a description may mention the old path

### 8. Server

| Route | Answer |
|---|---|
| `GET /v1/trash?project=` | The list |
| `POST /v1/trash/{id}/restore` with `{"project": "…"}` | The result, or 404 when it isn't in that trash. The app turns 404 into `null` |
| `POST /v1/trash/delete` with `{"ids": […]}` | `{"deletedIds": […]}` |

- Restore runs like the other board changes (`changeBoard`): it locks the project and waits for every other writer, so two restores can't both win and no lane can go meanwhile
- Add `trashed_tickets` and `ticket_lane_visits` to `tablesOfOneProject` in `transactions.go`, or every delete tells all windows that everything changed
- Read numbers in `ticket_json` without going through a float

### 9. Schema and migration
- Version 15 to 16: #450 merged first and took 15. Its table, triggers and upgrade step stay
- SQLite: `SCHEMA_VERSION`, the new table, `restored_at` in `CREATE TABLE` and `ADDED_COLUMNS`
- Postgres: `trash.sql`, run by `createSchema` and by the upgrade step like `questions.sql`, and `CurrentSchemaVersion`. A version 12 database has to run every step
- `trashed_tickets` goes into `tableNamesParentsFirst` in `import.go`, after `projects`
- `requireSoundRows` checks trashed tickets for old attachment folders, reading `images_json` out of `ticket_json`
- The migration refuses a trashed ticket Postgres could never restore, and names it: `ticket_json` or `lane_visits_json` that isn't valid JSON, text with a NUL character, or a value its column can't hold, such as a fraction in a whole number. The column checks see only escaped text there
- Fixtures in `server/testdata/`, and the version numbers written into `migration_test.go` and `schema_test.go`

### 10. Docs
`feature-map.md`: Delete ticket and Attachments in 3.8, and the storage description. It now says that deleting a ticket deletes its attachments folder.

## Acceptance criteria
On both stores unless it says otherwise.
- [ ] Delete, then restore: every `tickets` column, attachment and lane visit is as before, except `restored_at`, the start request, the refusal, and what a gone lane or taken number changes. The test fills every column, and fails when a new column isn't filled
- [ ] A ticket in a closing lane keeps its closed date, and gets no extra lane visit
- [ ] All three ways to delete put the ticket in the trash, and its attachments stay on disk
- [ ] The trash survives an app restart and lists newest first, only for its own project
- [ ] Lane gone: the ticket is in No status, its old visit is closed, and the new visit's `entered_at` equals `restoredAt`. The result names the lane
- [ ] A lane that is only in another workflow is kept
- [ ] Number taken: the restore uses the next free one and reports the old one
- [ ] No new ticket gets a trashed number: created, cloned, imported from GitHub or added by a CLI
- [ ] A stale window's save leaves a trashed ticket in the trash only, and the rest of that save goes through
- [ ] Creating a ticket with a trashed id is refused
- [ ] Two restores of one ticket: one succeeds, the other gets `null`
- [ ] A failed restore leaves the ticket in the trash
- [ ] Delete forever removes the row and the folder. Empty trash leaves a ticket that wasn't in its list
- [ ] Deleting forever a ticket that was just restored removes nothing, including its attachments
- [ ] SQLite boards and Postgres databases from version 12 on upgrade and keep their data
- [ ] Moving a SQLite board to the API keeps the trash, and a ticket trashed before the move can be restored after it
- [ ] A trashed ticket is in no state read, API ticket list, metric or ticket CLI result
- [ ] A ticket with questions keeps them through the trash, also when its number changes
- [ ] Typecheck and tests pass

## Covers #357's list
"Needed from #449" in #357's PRD, all four included: `restoredAt` set in the same transaction (3, 6), start request and refusal dropped (3), the No status visit starts at `restoredAt` (3), and the lane's name at the delete (1, 7).

## For #357
- Calls, through `phase999Api` on both stores: `listTrash(projectPath)`, `restoreTicket(projectPath, id)`, `deleteTrashedTickets(ids)`. Types `TrashedTicket` and `RestoredTicket` are in `src/shared/trash.ts`
- `goneLaneName` and `previousNumber` are left out of the result when they don't apply
- A ticket's open questions are over (`deleted`) from the delete on, and stay over after a restore. The user can reopen them in the Questions view
- After a restore, put the returned ticket in the store right away (`adoptTicketWrite`). A whole-state save sent before that leaves the ticket on the board: the restore doesn't add it to the baseline, so the save can't take it for deleted
- "Only in another workflow" isn't in the result: the returned ticket's lane is then not among the board's live lanes

## Known limits
- A ticket deleted forever can still be brought back by a stale window's save, without its attachments, as any deleted ticket can today
- A raw `sqlite3` insert can take a trashed number. The restore then picks another
- Attachments added on another Mac stay on that Mac

## Out of scope
- The trash on the board, its confirms and notices, and keeping restored tickets from starting agents: #357
- Rows deleted by outside SQL
- Automatic purge, and removing attachment folders when a project is removed for good, which doesn't happen today either

## Decisions
- A separate table, not a `deleted_at` column on `tickets`: agents and many queries read `tickets` directly, and each would have to filter
- The row is kept as JSON, not in twin columns: a column added to `tickets` but forgotten in the trash would be lost without anyone noticing
- One operation for Delete forever and Empty trash: they differ only in how many ids they pass
- A gone lane is handled by a real move after the insert: the triggers already do what is wanted, and #450's trigger will run too
- Restoring keeps `updated_at`: the user gets back the ticket they deleted, and `restoredAt` records the restore
- `closed_at` follows the lane as it is now: the app already keeps that rule for tickets on the board, and the metrics count by it
- No CLI commands for the trash: nothing asks for them yet
- Design not needed: nothing is shown in the app

By the In Development agent, 2026-12-31:
- `listTrash` of an unknown board is an error on both stores, like `listQuestions`: a wrong path can't look like an empty trash
- Trashing a ticket whose id is already in the trash replaces the older copy. Only outside SQL can cause it, and the delete would otherwise fail for good
- The server filters a restored row by the table's real columns (`InsertSaved`), as the app does with `PRAGMA table_info`: a column added later needs no change here
- The order of the ids that deleting forever returns isn't fixed

## Checked
2026-12-31, In Development, on SQLite and Postgres 17.12:
- `electron/storage/trash.test.ts` runs the same cases on both stores
- A copy of the live SQLite database went from version 15 to 16 with every table's rows kept. All 688 tickets were then trashed and restored: no column differed except `restored_at`, and all 2,100 lane visits were back
