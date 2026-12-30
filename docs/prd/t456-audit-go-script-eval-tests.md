# PRD — #456 Audit the Go server, script and static eval tests

Branch `t456-audit-the-go` · worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t456`

This PRD adds to the ticket: the ticket has the file list, the baseline and the acceptance criteria. Where the two differ, the PRD wins. Written from the code at `d909bb60`. No tests were run for it: findings come from reading the code, and those marked "check" are not settled yet.

## What we're building
An audited version of the 32 test files this ticket owns, plus `scripts/ticket-cli-suite.mjs`. Every test left in them can fail for a real reason, and none depends on how busy the machine is or where the temp folder is.

## Who it's for
- The user, who re-runs CI when a test fails for no reason
- The agents that run these tests in their worktrees, often several at once on the same Mac

## Problem it solves
- Short time limits can fail a run with nothing broken
- Some tests compare the code with its own constants or a made-up table, so they pass when the real thing breaks
- Nobody has audited these files since they were written

## How it should work

### 1. Which tests stay
Same rules as #446. Read the code a test covers before judging it. Then, in this order:

| The test | Do |
|---|---|
| Compares a value with itself, or with the constant it was built from | Rewrite with a literal if the behavior is real, else delete |
| Only checks what its own mock or fixture returns | Rewrite to check what the code does with it, else delete |
| Sets up a state no caller, saved data or outside input can produce | Delete. The PR says what prevents the state |
| Repeats another test: same branch, same kind of input | Keep the clearer one. The PR names it |
| Covers real behavior, but would pass if that behavior broke | Tighten |
| Anything else | Keep |

- Unsure whether a state is reachable: keep the test. Old databases, hand-edited files and API answers are all reachable
- A test that names a ticket (`#338`) guards a past bug or a promise. Delete it only if another test fails when that breaks
- Missing edge cases: look at each branch, error path and limit in the covered code. Add a test only when a real input reaches it. Prefer a row in an existing table

**These look like duplicates or tautologies, and stay:**
- The shared CLI suite running against both the Go CLI and `pt`
- TypeScript and Go tests reading the same `server/testdata` files
- `normalizeVersion` against `normalizeSemanticVersion`: the script holds a copy of the app's pattern, and this test keeps the two equal
- The three checks per prompt file in `lint.test.ts`, and the prompt snapshots

### 2. Time limits
A limit that only ends a hung test should be generous: it costs nothing when the test passes. Use 30s for each of these.

| Where | Now | Why it is short |
|---|---|---|
| `api/state_test.go:236`, each stream event | 1s | A busy machine can miss it. Change the "nothing within a second" text too |
| `api/state_test.go:275`, opening a stream | 5s | After a lost connection the server itself waits 1s before it reconnects |
| `postgres/schema_test.go:420`, startup beside a reader | 5s | Includes connecting. If the lock wait comes back, it still fails, only later |
| `main_test.go:111`, server stop | 10s | The test leaves a connection open, and the server waits up to 5s for it, so half the limit is used every time |

- `ticket-cli-suite.mjs`: three tests set 20s. For `pt` that raises the 5s default, but for the Go CLI it cuts the 60s one. Use 60s
- `release.test.mjs`: keep 30s only if its slowest test stays under 10s with a full `bun run test` running beside it. It took 8 to 13s for the file before. Otherwise use 60s
- Keep `pg_sleep(0.02)` and the 20ms retry in `openStream`, as decided on the ticket
- Don't change limits in the server code, such as `shutdownTimeout`

### 3. Tests to tighten

| Test | Weakness | Change |
|---|---|---|
| `dev.test.mjs`, 3 checks | Compare with `MAIN_CHECKOUT_PORT`, which the code returns | Use `5173` |
| `scale-test.test.mjs`, caps | Compare with `TICKET_CAP` and `WALL_CAP_MS` | Use `20_000` and one hour in ms. Also check that just under each cap keeps going |
| `notarize-progress.test.mjs`, "wraps the app notarization…" | Only checks that something was logged | Check that the start and finish messages name `app` |
| `set-ticket-version.test.mjs`, `applyVersion` | Made-up `tickets` table | Create the database from `server/testdata/sqlite-schema.sql`, which `schemaFixture.test.ts` keeps equal to the app's schema |
| `test-app.test.mjs`, `resolveOriginSpace` | Same, made-up table | Same fix |
| `lint.test.ts`, SQL and database path checks | Nothing proves the two patterns still match anything | Add one test with examples each pattern must catch and must let through, like the one for lane ids |
| `tickets_test.go`, `TestEveryRouteNeedsTheToken` | An unknown path also gives 401, so a wrong route in the list passes | Move its routes into the list in `TestEveryNewRouteNeedsTheToken`, which also checks that each route exists. Rename that test, since it then covers all routes |

With the real schema, foreign keys and required columns apply. Insert the project rows the tickets need, and don't turn the checks off.

### 4. Possible duplicates (check)
`postgres/schema_test.go` has four tests that add missing columns to an older database. `TestEnsureSchemaUpgradesOlderVersions` removes the same lane runner and variables columns as `…AddsTheLaneRunnerColumns` and `…AddsVariablesToAnOlderDatabase`.
- The two single tests also check things the upgrade test doesn't: a second start, the defaults of existing lanes, and the column type and sort order. Keep those checks if you merge them
- `…AddsStoryPointsToAnOlderDatabase` stays. Story points were added after version 14, so such databases exist

### 5. Order of work
1. Merge `origin/main`. If #446 has changed `ticket-cli-suite.mjs`, start from that version
2. Get Postgres running and record the "before" numbers
3. Sections 2 and 3, then read every remaining file with the table in section 1
4. For each tightened test, break the code it covers, see it fail, and undo the break
5. Record the "after" numbers with the same commands

### 6. What the PR reports
- Each of the 32 files and `ticket-cli-suite.mjs`: kept, changed or trimmed, and why
- Deleted tests, each with its row from section 1, and the covering test for duplicates
- Tightened tests, with what was broken to prove each one
- Number of tests and run time before and after, in CI and locally
- Bugs found, with their ticket numbers

## Edge cases
- **Docker still doesn't answer.** On 2026-12-30 it gave a 500 error on this Mac. Restart Docker Desktop only if no other agent is using it. Any Postgres 17 works through `TEST_DATABASE_URL`. If there is none, finish the rest, let CI on the pull request run the Postgres tests, and list in the PR which tightened tests could not be proven
- **The covering test is in a file another audit ticket owns.** Keep the copy here, unless the PR confirms the other one is on `main` at merge
- **A shared suite change breaks `pt.test.mjs`.** Run that file too, but don't edit it. Change the suite instead
- **A test shows a real bug.** Make a ticket. Don't loosen the test

## Acceptance criteria
Those on the ticket, plus:
- [ ] The limits in section 2 are changed
- [ ] The tests in section 3 are tightened, or the PR says why one was not
- [ ] `scripts/pt.test.mjs` passes with the changed `ticket-cli-suite.mjs`
- [ ] Every changed test file passes when run alone, and the `scripts/` and `evals/static/` ones pass with `TMPDIR` inside the checkout

## Out of scope
As on the ticket.

## Decisions
- PRD needed: the change spans 33 files and leaves open what counts as junk
- No speed target. The ticket asks for before and after numbers only. The slow Go packages make a new database per test, and that keeps tests apart, so don't share databases to save time
- The server stop test keeps its 5s wait. It checks that an open connection can't block the stop, and shortening it would need a change in the server
- 30s for hang limits, because a longer limit only delays a real failure
- Unclear tests stay: a useless test costs seconds, a lost one can let a bug through
- Merged the lane runner and variables tests into `TestEnsureSchemaUpgradesOlderVersions` (In Development): it now also checks a second start, the defaults of existing lanes, and the type and sort order of each column. The way columns are added does not depend on the version
- Every bad port must name the 1 to 65535 range: the shorter check also matched the "can't listen" error, so it passed with the range check broken
- The two script tests share `scripts/lib/app-schema-database.mjs`, so a renamed column fails both
- `TestQuestionWritesReachOpenStreams` (from #450) is fixed here: it asked its first question before opening the stream, so a slow notification arrived on the stream. The server code is right
- `release.test.mjs` keeps its 30s limit: its slowest test stayed under 10s during a full `bun run test`
