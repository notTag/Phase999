# PRD: #368 Agent prompts name the next lane as text, so a rename leaves the old name

- Branch: `t368-agent-prompts-name`
- Worktree: `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t368`

## What we're building

1. A ticket's Next Lane pick is cleared by the database whenever the ticket changes lane, so a used pick can't send it somewhere old.
2. With that in place, the In Development and Merge Request Review prompts stop typing out the next lane's name.

## Who it's for

Board owners who rename lanes, and the lane agents that read these prompts.

## Problem

- Both prompts contain a typed name: "Merge Request Review" (in-pr) and "Release" (in-dev). Renaming the lane leaves the old name.
- `{{next_lane}}` would fix it, but it prefers the ticket's own pick over the lane's Next Lane (`effectiveNextLaneId`, `src/shared/board.ts`). Agents move tickets with plain SQL that often leaves the pick behind, so the token could send a merged ticket back to In Development.
- Leftovers come in two forms: `move_to_lane_id`, and an unconditional Next Lane rule (one rule, no text). On 2027-01-01 the live database had 39 tickets with a pick, 35 of them naming a lane the ticket had already left. Most of its one-row rules are leftovers too.

## How it should work

### 1. Trigger `tickets_next_lane_on_move`

On `AFTER UPDATE OF lane_id ON tickets`, when the lane really changed:

- Clear `move_to_lane_id`, unless the same statement gave it a different value.
- Clear `next_lane_rules_json` when it is unconditional, unless the same statement gave it a different target lane. Compare target lanes, not JSON text: the app rewrites the JSON's spacing when it saves.
- Leave conditional rules, several rules, an empty target and unreadable JSON alone. Unreadable JSON must never make the move fail.
- Don't touch `ready_lane_id` or `updated_at`.

SQLite, in `CLOSED_AT_TRIGGERS_SQL` (`electron/storage/schema.ts`). Run on a copy of the live database on 2027-01-01 with the right result for a plain move, same lane, reformatted rule, new pick, conditional rule and bad JSON:

```sql
CREATE TRIGGER IF NOT EXISTS tickets_next_lane_on_move
AFTER UPDATE OF lane_id ON tickets
WHEN NEW.lane_id IS NOT OLD.lane_id
BEGIN
  UPDATE tickets SET move_to_lane_id = NULL
  WHERE id = NEW.id AND NEW.move_to_lane_id IS OLD.move_to_lane_id;
  UPDATE tickets SET next_lane_rules_json = NULL
  WHERE id = NEW.id AND <unconditional target of NEW> = <unconditional target of OLD>;
END;
```

The unconditional target is the rule's `laneId` when `json_valid`, then `json_array_length = 1`, then a rule text that is blank after trimming spaces, tabs and newlines; otherwise NULL. Nest the checks in `CASE`, because `json_array_length` raises an error on bad JSON. Build it with a small TypeScript helper like `isClosingLane`, used by the trigger and the cleanup.

Postgres: the same, as a function plus trigger in a new `server/internal/postgres/next-lane.sql`, following `questions.sql`. Check JSON with `IS JSON ARRAY` (the repo runs Postgres 17). This SQL is not written or tested yet.

### 2. One-time cleanup on upgrade

- Schema version 16 → 17 in `schema.ts` and `server/internal/postgres/schema.go`.
- Clear a pick, or an unconditional rule, whose target has a `ticket_lane_visits` row for that ticket with `left_at` set. All projects in the file.
- SQLite: a `...Once()` method gated on the stored version, run after `backfillLaneVisitsOnce` and `moveTicketNextLaneIntoRulesOnce`.
- Postgres: `upgradeFromVersion[16]` runs `next-lane.sql`, which holds the trigger and the cleanup. `createSchema` runs it too; on an empty database the cleanup does nothing.

### 3. Prompt files

The installed app reads these two files from the main checkout, so they change for the user at merge, before the release with the trigger is installed. A token there would follow leftover picks in that gap. So they name no lane and keep the id as a fallback:

- `SwimlaneAgentPrompt/In-Development/AgentPrompt.md` step 6: `move the ticket to the Next Lane named above (if none is named, in-pr) and update it's status.`
- `SwimlaneAgentPrompt/Merge-Request/AgentPrompt.md` Post Merge step 1: `Move the ticket to the Next Lane named above (if none is named, in-dev).`

"Above" is the lane's saved prompt, which the app puts before the file.

### 4. This board's saved prompts

Two files in `docs/prompt-proposals/`, `prompt: agent`, each changing one line to the tokens:

- `t368-in-development-next-lane.md` (lane `in-development`): `... move the ticket to the "{{next_lane}}" swimlane ({{next_lane_id}}) and update it's status.`
- `t368-merge-request-next-lane.md` (lane `in-pr`): `1. Move the ticket to "{{next_lane}}" ({{next_lane_id}}).`

The reason line in each: accept only once a release with #368 is installed. The user accepts them in the lane's settings. Never write saved prompts with SQL.

## Cases

| Case | Result |
| --- | --- |
| Plain SQL moves a ticket with a leftover pick | Pick cleared |
| `lane_id` written with the same value | Pick kept |
| Move and a different pick in one statement | New pick kept |
| Move that repeats the same pick | Cleared: it can't be told from a leftover. The lane's Next Lane applies |
| Unconditional rule, any JSON spacing | Cleared |
| Conditional rule, or several rules | Kept |
| Rules column is NULL, empty, `[]` or bad JSON | Kept, the move succeeds |
| One `UPDATE` moves several tickets | Each handled on its own |
| User drags a ticket or changes its lane in the modal | Cleared too. Today it stays, and could send the ticket back |
| Lane deleted, its tickets go to No status | Pick cleared, same as any move |
| Trashed ticket restored to a lane that still exists | Pick kept, no lane change |
| Trashed ticket restored to No status because its lane is gone | Cleared |
| Full auto, `pt ticket move` and release moves | Unchanged, they already clear |
| User sets a Next Lane while the ticket is in the lane | Kept, and the token follows it |
| Lane has no Next Lane | Token prints `none`, as today |
| Cleanup: pick names a lane never visited, or the current lane | Kept. The app ignores a pick of the current lane, and leaving the lane clears it |
| Cleanup: user deliberately picked a lane the ticket was in before | Cleared once, at upgrade. Nothing records when a pick was made |
| Ticket moved by SQL while the app is closed | Works, the trigger is in the file |
| Older checkout's `pt` on the upgraded file | Refuses to write, as with every schema bump |

## Execution plan

1. Trigger and helper in `schema.ts`; version 17; cleanup method in `stateRepository.ts`.
2. `next-lane.sql`, `schema.go` (embed, `createSchema`, `upgradeFromVersion[16]`, `CurrentSchemaVersion`).
3. Refresh `server/testdata/sqlite-schema.sql` with `bun run test -u`, and check that only the trigger and version changed.
4. Tests:
   - `storage.test.ts`: the trigger cases above through plain SQL; the cleanup from a version 16 file, run twice to show it happens once; a lane change through `updateTicket` returns the cleared pick, so the open board matches the file.
   - `schema_test.go`: add the cases to `TestTriggersMatchSQLite` and add `move_to_lane_id` and `next_lane_rules_json` to its `ticketState`; upgrade from 16; the trigger count 9 → 10; hard-coded versions `16` → `17` and the "newer version" case `17` → `18`.
   - `agents.test.ts`: a ticket moved to `in-pr` with its pick cleared gets "Release" (in-dev) from the new line, and a renamed lane gives the new name.
5. Edit the two prompt files. Update the eval snapshots; read the diff first. The eval fixture needs no `nextLaneId`.
6. Write the two proposal files. Check each with `promptChangeState` against the saved prompt (read-only): it must be `ready`.
7. `feature-map.md`: the new trigger next to the Next Lane tokens, and "nine triggers" → ten. Add the bug to `bugs.md`.
8. Run `bun run test`, `bun run typecheck`, `bun run test:go-cli`, the Go tests and the static evals. Postgres tests need `TEST_DATABASE_URL`; if Docker doesn't answer, any Postgres 17 works, and CI runs them.
9. Test in a test app window titled with #368, on its own data folder: move a ticket with `sqlite3`, rename Release, look at the built prompt. Close the window after.

## Acceptance criteria

- [x] A plain SQL `UPDATE` of `lane_id` clears `move_to_lane_id` and an unconditional Next Lane rule; conditional rules stay
- [x] An update that leaves the lane unchanged keeps the pick
- [x] A different pick set in the same statement as the move is kept
- [x] Bad JSON in the rules column doesn't stop a move
- [x] SQLite and Postgres behave the same
- [x] After the upgrade, no ticket has a pick or unconditional rule for a lane it has already left
- [x] The two prompt files contain no lane name
- [x] Both proposal files are `ready` against the prompts saved today. Once accepted, a lane rename shows in the built prompt
- [x] A ticket moved into Merge Request Review by plain SQL with a leftover `in-development` pick gets a prompt that names Release (`in-dev`)
- [x] Tests and static evals pass

## Design

Not needed: no screen, control or layout changes.

## Decisions

- Trigger, not a prompt rule or `pt ticket move`: it covers every way a ticket moves, including the SQL in CLAUDE.md.
- Prompt files say "the Next Lane named above" instead of the token (changes the Idea lane's approach): the installed app reads them at merge, before the trigger exists.
- Dragging a ticket clears its pick too: one rule for every move, and a pick is for leaving the lane it was made in.
- The cleanup also covers unconditional rules: the tokens follow them the same way.
- Postgres reads the rules inside an exception block, not with `IS JSON ARRAY`: that also covers valid JSON Postgres can't turn into text, such as `\u0000`.
- The trigger tests are in their own file, `electron/storage/nextLaneOnMove.test.ts`, so they run on both stores.
- The Idea lane's saved prompt needs no change: on 2027-01-01 it already uses the tokens.
- Cancel in the ticket window puts the next lane back after a lane change: the window promises to undo its own edits (review).
- The trigger uses `json_extract`, not `->>`: agents open the file with the Mac's own `sqlite3`, and versions before 3.38 refuse a schema that contains `->>` (review).
- The one-time cleanup skips tickets in the trash: the trash (#449) has not been in a release, so no trashed ticket predates the trigger for a released user (review).

## Out of scope

- Other boards' saved prompts
- The SQL in the user's CLAUDE.md
- A stale ready mark (`ready_lane_id`) after a plain SQL move

## Open questions

None
