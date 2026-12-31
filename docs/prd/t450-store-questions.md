# PRD: Store agents' questions and answers (#450)

Required: yes. It adds saved data to both ticket stores, and a wrong rule could lose the user's answer.

This PRD is the spec. Where it differs from the ticket, the PRD wins.

## Design
Not needed: nothing is shown in the app.

## What we're building
A `questions` table in both ticket stores (SQLite and Postgres), with six operations: ask, list, answer, confirm, withdraw and reopen. The database itself marks open questions over when their ticket moves on or is deleted.

First of three tickets: #402 shows the questions and takes the answers, #451 tells agents how to ask.

## Who it's for
- #402: lists a board's questions, answers one, reopens one
- #451: agents ask, read, confirm and withdraw. The app passes answers nobody picked up to a ticket's next agent

## Problem it solves
Questions sit in tabs and markdown files. The ticket store can't hold a question, its answer, or whether the answer arrived.

## How it should work

### 1. A question

| Column | Field | Value |
|---|---|---|
| `id` | `id` | Made by the store, returned by ask |
| `project_path` | `projectPath` | The board. Foreign key to `projects`, `ON DELETE CASCADE` |
| `ticket_id`, `ticket_number` | `ticketId`, `ticketNumber` | Both or neither. **No foreign key**, so they outlive the ticket |
| `lane_id` | `laneId` | The lane it was asked in, see 2. Can be empty |
| `asker` | `asker` | `ticket-agent`, `lane-orchestrator` or `lead` |
| `session_id` | `sessionId` | Optional: not every session knows its id |
| `question`, `recommendation` | same | Text exactly as written. The recommendation is optional |
| `outlives_lane` | `outlivesLane` | 0 or 1, default 0 |
| `state` | `state` | `open`, `answered`, `over` or `withdrawn` |
| `answer` | `answer` | Only when answered |
| `over_reason` | `overReason` | `moved` or `deleted`, only when over |
| `asked_at`, `answered_at`, `delivered_at`, `ended_at` | camelCase | ISO UTC with ms. `ended_at` is for over and withdrawn |

"Delivered" is not a state: it is an answered question with `delivered_at`.

`CHECK` constraints hold these rules on both stores, so a plain `sqlite3` write can't break them:
- the allowed values of `asker`, `state` and `over_reason`
- question and answer aren't blank (spaces, tabs and line breaks only)
- `answer` and `answered_at` exactly when answered, `delivered_at` only when answered, `over_reason` exactly when over, `ended_at` exactly when over or withdrawn

### 2. The operations

| Operation | Works when | Effect |
|---|---|---|
| Ask | The board exists, and so does the ticket if one is given | Stored as open. Returns the question with its id |
| Read one | By id | The whole question |
| List | By board | All its questions in every state, oldest first. Never another board's |
| Answer | Open | Saves the text untrimmed. A blank one is an error |
| Confirm | Answered, not delivered yet | Sets `delivered_at` |
| Withdraw | Open | Withdrawn |
| Reopen | Over | Open again. Text and asked time stay, `over_reason` and `ended_at` are cleared |

**Answer, confirm, withdraw and reopen return `{ changed, question }`**, with the question as it is now. When the operation doesn't apply, nothing changes, `changed` is `false`, and it isn't an error. The caller tells from the question what happened:

| Call | `changed: false` and the question is | Means |
|---|---|---|
| Answer | answered | Someone was first: this is the answer that counts |
| Answer | over or withdrawn | Ended meanwhile |
| Confirm | answered, with `deliveredAt` | Already delivered: another session has it |
| Confirm | anything else | There is no answer |
| Reopen | open | Already open |

A question that no longer exists is an error in the CLIs, a 404 in the API, and `null` in the app.

**The lane of a question**
- A ticket question gets the lane the asker gives. With none (the Lead), it gets the ticket's lane at that moment
- If the ticket isn't in the given lane, ask is refused and names the lane it is in: the question would be over at once. With "outlives the lane" it is accepted
- A board question from a lane orchestrator needs a lane, one from the Lead has none. A ticket agent always needs a ticket

### 3. Marking over
Two triggers on `tickets` in each store:

| Event | Marks over | Reason |
|---|---|---|
| `lane_id` changes | The ticket's open questions asked in the lane it leaves, except those that outlive the lane | `moved` |
| The ticket is deleted | All its open questions, also those that outlive the lane | `deleted` |

- Answered and withdrawn questions, and board questions, are never touched
- A question reopened after its ticket left stays open on later moves. If the ticket goes back to that lane and leaves it again, the question is over again
- Deleting a board removes its questions by the cascade. `sqlite3` has foreign keys off, so there `removeRowsOfDeletedProjects` does it at the next start. It already handles any table with a foreign key to `projects`
- Removing a scan folder only archives the board, so its questions stay

### 4. App
- `src/shared/`: the `Question` and `QuestionChange` types and one check for blank text
- `StateRepository`: all operations. The CLI uses them too
- `StateStorage` and the bridge get only what the app calls: `listQuestions(projectPath)`, `answerQuestion(id, answer)`, `reopenQuestion(id)`. On both stores and through every bridge file the ticket lists
- **Not part of `Phase999State`.** Saving a board can't wipe questions
- Each write is one `UPDATE … WHERE id = ? AND state = …` in a transaction, then a read. Don't read first and decide in code
- Outside changes already arrive: `data_version` moves for any table, and the API sends change events

### 5. Server
- `GET /v1/questions?project=`, `GET /v1/questions/{id}`, `POST /v1/questions`, and `POST /v1/questions/{id}/answer`, `/confirm`, `/withdraw`, `/reopen`
- The last four answer 200 with `{ changed, question }`, also when nothing changed. A 409 would lose the question
- Ask locks the ticket row first, so a move at the same moment can't leave an open question behind. The others lock the question row and check its state after that
- Add `questions` to `tablesOfOneProject` in `transactions.go`. Without it every question makes all boards refresh

### 6. Schema: 14 to 15, or the next free number
- SQLite: the table in `SCHEMA_SQL`, the triggers next to `CLOSED_AT_TRIGGERS_SQL`, `SCHEMA_VERSION`. Existing files get both on open
- Postgres: one SQL file with table, functions and triggers, run by `createSchema` and by the upgrade step, so the two can't differ. Text columns use `COLLATE "C"`
- `tableNamesParentsFirst` in `import.go`: after `projects`
- Fixtures: refresh `sqlite-schema.sql` with `bun run test -u`. In `schema_test.go`, "newer version" goes up by one

### 7. Ticket CLIs
Same commands, options and output in `ticket-cli.mjs` and `server/internal/cli/`:

```
question ask --asker ticket-agent|lane-orchestrator|lead --text-file f [--recommendation-file f]
             [--ticket <n>] [--lane <lane>] [--session <id>] [--outlives-lane true]
question get <id>
question confirm <id>
question withdraw <id>
```

- Text only comes from files, read as they are, trailing line break included
- `ask` and `get` print the question, `confirm` and `withdraw` print `{ changed, question }`. Nothing changed is exit code 0
- A question of another board counts as not found
- Answer and reopen are not in the CLIs: only the user answers
- The Go CLI only accepts `ticket` and `lanes` today (`Handles` in `cli.go`): add `question`

### 8. The `sqlite3` statements
For the PR description, so #451 can copy them.

```sql
-- Ask about a ticket. No row back: the ticket isn't in that lane
INSERT INTO questions (id, project_path, ticket_id, ticket_number, lane_id, asker, session_id, question, recommendation, outlives_lane, asked_at)
SELECT lower(hex(randomblob(16))), project_path, id, number, lane_id, 'ticket-agent', '<session id>',
  CAST(readfile('<file>') AS TEXT), NULL, 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM tickets WHERE id = '<ticket id>' AND lane_id = '<lane id>'
RETURNING id;

-- Ask about the board. The lead uses NULL as the lane
INSERT INTO questions (id, project_path, lane_id, asker, question, asked_at)
SELECT lower(hex(randomblob(16))), path, '<lane id>', 'lane-orchestrator',
  CAST(readfile('<file>') AS TEXT), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM projects WHERE path = '<project path>'
RETURNING id;

-- Read
SELECT json_object('state', state, 'answer', answer, 'deliveredAt', delivered_at) FROM questions WHERE id = '<id>';

-- Confirm. A row back: confirmed now. None: read it, delivered_at set means already delivered
UPDATE questions SET delivered_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE id = '<id>' AND state = 'answered' AND delivered_at IS NULL RETURNING id;

-- Withdraw. No row back: it wasn't open any more
UPDATE questions SET state = 'withdrawn', ended_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE id = '<id>' AND state = 'open' RETURNING id;
```

- With "outlives the lane": `outlives_lane` 1, `'<lane id>'` in place of the selected `lane_id`, and no `lane_id` in the `WHERE`
- A missing question file fails on `NOT NULL`. A missing recommendation file is stored as no recommendation
- Leave out the `--` lines in a `sqlite3 <db> "…"` call: an argument that starts with `--` is read as an option
- Read with `json_object`: plain `sqlite3` output leaves line breaks bare and may rewrite control characters

### What #451 asked for

| Need | Covered by |
|---|---|
| Asking returns the id | 2, 7, 8 |
| Text from a file on both stores, unchanged | 7, 8 |
| State and answer by id | `question get`, and Read in 8 |
| "Confirmed now" or "already delivered" | `changed` and `deliveredAt`; in SQL, a row or none |
| One ticket's undelivered answers, with who asked | `listQuestions`, filtered by `ticketId`, `asker`, `answered` and no `deliveredAt`. No call of its own |

#451 also lists a name (tab title) for the asker. That isn't stored: #402 finds the tab from the kind, the lane and the session id.

## Acceptance criteria
These replace the ticket's list.
- [ ] All six operations work on both stores, each through the path in 4, 5 or 7
- [ ] Two answers to one question at the same moment: one is kept, the other caller gets `changed: false` and the answer that counts
- [ ] Two confirms: the second gets `changed: false` and `deliveredAt`
- [ ] Confirming a question that isn't answered, answering or withdrawing one that isn't open, and reopening one that isn't over change nothing
- [ ] A move by the app, by each CLI and by `sqlite3` marks the ticket's open questions from that lane over. Those that outlive the lane, answered ones, board questions and other tickets' questions stay as they are
- [ ] Saving a ticket without changing its lane marks nothing over
- [ ] A question reopened after its ticket left stays open on the next move
- [ ] Deleting a ticket keeps its questions with their number and marks the open ones over. Deleting a board removes its questions, also with foreign keys off. The app loads after both
- [ ] Asking for a lane the ticket isn't in is refused, and accepted with "outlives the lane"
- [ ] Listing a board never returns another board's questions
- [ ] Quotes, line breaks, leading and trailing spaces, `$(...)` and backticks read back exactly as written, from both CLIs, the app and `sqlite3`
- [ ] Blank questions and answers are refused on both stores, also from `sqlite3`
- [ ] The app sees a question written from outside, also one written while it was closed, and saving the board keeps it
- [ ] Existing SQLite and Postgres databases upgrade and keep their data
- [ ] Moving a SQLite board to the API keeps its questions in every state
- [ ] The statements in 8 work on the real schema
- [ ] Typecheck, app tests and server tests pass

## Tests
- `electron/storage/questions.test.ts`: the rules in 2 and 3, a stale window saving the board, and the statements in 8
- `apiStorage.api.test.ts`: two clients answer one question
- `server/internal/api/`: each route, another board's question, a missing one. Run a move against an ask at the same moment
- `schema_test.go`: upgrade from 14, then a move marks a question over. `migration_test.go`: one question per state survives
- `scripts/ticket-cli-suite.mjs`: runs against both CLIs

## Checked
2026-12-30, with this table and these triggers on the repo's own schemas:
- **SQLite (in memory):** first answer wins, confirm twice, move, reopen then move, ticket and board deletion, blank text, a missing file, and text with quotes, `$(...)`, backticks and line breaks
- **Postgres (PGlite, one connection):** the same without confirm and the missing file
- **Not tried:** two Postgres connections at once, the upgrade, the import. Docker wasn't running

2026-12-30, In Development, on Postgres 17.12 and SQLite:
- Two connections at once (ask against a move, five answers, five confirms), the upgrade from 12, 13 and 14, and the import of one question per state
- A copy of the live SQLite database: it upgrades and keeps every table's rows, and the statements in 8 work there with `/usr/bin/sqlite3`

## Watch out for
- **#449** (trash, In Development, PRD on branch `t449-keep-deleted-tickets`) also takes schema version 15. Whichever merges second takes the next number and keeps the other's table and upgrade step. Both also edit `tableNamesParentsFirst` and `tablesOfOneProject`
- **Trashing and restoring:** #449 removes the `tickets` row, so the delete trigger fires and marks open questions over. A restore puts the ticket back under the same id, so its questions belong to it again and stay as they are. If the restore gives it a new number, `ticket_number` keeps the old one: update it in the restore. Whichever merges second tests both
- Don't open this branch's app on the live database before release: the installed `pt` then refuses to write. Use `bun run test-app --ticket 450`
- The app doesn't see its own writes as outside changes. A move in the app marks questions over without an event: #402 handles that
- After a timeout, an answer may have been saved. Sending it again gives `changed: false` with the user's own text as the answer. #402 should treat equal text as sent

## Docs
`feature-map.md` (tables and triggers), and the README's CLI section.

## Out of scope
- The Questions view and the count (#402), and every prompt change (#451)
- Changing or deleting an answer
- Cleaning up old questions
- Importing `openquestions.md`

## Decisions
By the PRD agent, 2026-12-30. The Idea agent's decisions in the ticket still hold.
- **`changed` plus the question, not an error code.** Every caller needs the question as it is now, and its state already says why nothing happened
- **Rules as `CHECK` constraints.** Agents may write with `sqlite3`, which skips the app's code
- **Asking for a lane the ticket has left is refused** unless the question outlives the lane. Accepted, it would stay open for ever, because the ticket never leaves that lane again
- **No answer or reopen in the CLIs.** An agent could answer its own question
- **No call for undelivered answers.** The list has everything needed to filter
- **The asker's name isn't stored.** Nothing reads it

By the In Development agent, 2026-12-30:
- **The blank check strips spaces, tabs, line feeds and carriage returns only**, the same in the app, the server and both databases, so no layer refuses text another accepts
- **Fields without a value are left out of the JSON**, not `null`, like a ticket's fields. Both CLIs print the same
- **Listing an unknown board is an error on both stores**, not an empty list, so a wrong path can't look like "no questions"
- **Asking doesn't check that a given lane still exists on the board.** The CLIs only accept known lanes, and a ticket can sit in a lane the board no longer has
- **The database also refuses a ticket id without a number, and the reverse**

By the Merge Request Review agent, 2026-12-30:
- **The id is `NOT NULL` on SQLite too.** SQLite allows NULL in a text primary key, and a question without an id can't be answered
- **Listing on the API waits for the app's own earlier writes**, so a move just made already counts

## Estimate
3 points and about 900,000 tokens still stand.

## Branch / worktree
- Branch: `t450-store-agents-questions`
- Worktree: `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t450`
- Holds the code, this PRD and query log entries

## Open questions
None
