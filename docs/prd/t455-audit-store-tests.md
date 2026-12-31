# PRD — #455 Audit the Pinia store tests

Branch `t455-audit-the-pinia` · worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t455`

This PRD adds to the ticket: the ticket has the file list, the baseline and the acceptance criteria. Where the two differ, the PRD wins. Written from the code at `7cef8099`.

## Design
Not needed: only tests and their helpers change. Nothing the user sees or interacts with does.

## What we're building
An audited version of the 19 test files in `src/stores/`. Every test left in them can fail for a real reason, passes in any order, and covers something the app can reach.

## Who it's for
- The user, who relies on a green run before merging
- The agents that change the launch, queue and hand-off code, where a missed bug starts the wrong agent or none

## Problem it solves
- Some tests pass whatever the app does, so they hide missing coverage
- Four tests pass only because of the tests that run before them
- Four stores have no test file, and some of their failure cases are not tested anywhere

## How it should work

### 1. Which tests stay
Use the table and the rules under it in section 1 of #446's PRD: `git show t446-audit-tests:docs/prd/t446-audit-tests.md`. When a test's value is unclear, it stays.

For these files, "only checks its own mock" needs care:
- `mockEntityWrites` in `projectsStoreHarness.ts` copies database rules: `settleTicketWait`, `claimStartRequest` and `saveStartRefusal` decide when to return `null`. A test is worth keeping if it checks what the store does with the answer. It is not if it only checks that the copy returned `null`; the storage tests cover the real rule
- A check that a bridge call got the right arguments is real behavior, not a mock check
- If a copied rule differs from the one in `electron/storage/`, fix the copy

### 2. Tests that depend on order
Found with five shuffled runs of `bunx vitest run src/stores --sequence.shuffle.tests --sequence.seed=<n>`: seeds 1, 2 and 5 failed four tests, seed 3 failed three, seed 4 none.

| File | Test |
|---|---|
| `projects` | `placeLane` > "moves the lane back to its original slot and re-reads when the write fails" |
| `projects` | `placeLane` > "takes a failed move back before a write queued behind it reads the state" |
| `projects` | `placeLane` > "un-stacks the lane again when the stacking write fails" |
| `agentRuns` | full auto handoff > "opens the destination lane's orchestrator, with its additional context, for the handed-off tickets" |

- Likely cause, not confirmed: most files call `vi.clearAllMocks()`, which keeps the answers a mock was given, so one test's answers reach the next. Confirm it before fixing
- If confirmed, use `vi.resetAllMocks()` and then set up the defaults the test needs, as `launchRetries` and `startRequests` do. Resetting also drops the defaults in `projectsApiMock.ts`
- State kept outside Pinia also survives between tests: `saveQueue`, `startupChecks` and `parkedOffViewMoves` in `projects.ts`, `pickupQueue` in `startRequests.ts`, `releaseQueue` in `ticketWaits.ts`. A test must leave nothing pending in them. Don't add a reset to the app only for tests

### 3. Weak checks to tighten
The values were read by running each test.

| Test | Now | Check instead |
|---|---|---|
| `openSessions:125` | The tab is defined | The tab is in `ghostty` with the title `LEAD_TITLE` |
| `projects:1085` | An orchestrator is defined | It is the In Development lane's orchestrator and it watches #7 |
| `startRequests:273` | There is some reason | The reason is `Unknown machine: pc` |
| `headlessStartQueue:297`, `projects:359` | `toBeFalsy()` | The exact empty value |
| `workflowLaneEdit:45` | Waits one `Promise.resolve()` so that a switch is queued first. The test also passes without the wait, so it doesn't prove the order | Hold the `activateWorkflow` answer, start the save, check that `updateLane` was not called yet, then release it |

These are a starting point: the whole of each file still has to be read.

### 4. Waits
- `flushLaunches` in the harness and `settle` in `theme.test.ts` wait with `setTimeout(0)`. They stay: with mocks that answer at once, every pending promise finishes before the timer runs, however many steps the code gains. They are not a guess about time
- They don't cover code that uses a real timer, such as a launch retry. Those tests use fake timers
- A test that uses either one to check that nothing happened must fail when the thing does happen. Prove it the same way as a tightened test

### 5. Missing cases
Check first that no other test covers the case. Add a small test file for a store only when it has a case to put in it.

| Store | Cases to check |
|---|---|
| `openIn` | A saved app that no longer exists gives the default. Choosing an unknown id changes nothing. A valid choice is saved. No store test reaches this, because the shared `localStorage` mock always answers `null` |
| `models` | A failed first check leaves the list empty, stops loading, and is tried again next time. A failed refresh stops loading and keeps the old list. A bridge without model detection |
| `release` | A run already in progress is shown after `load`. A project that can't release. Progress of one project doesn't change another's. `ReleaseDialog.test.ts` covers the rest |
| `startFailures` | A second failure of the same ticket replaces the first. Wording with none, one and several tickets to retry. `startQueue`, `headlessStartQueue` and `MessageBanners` tests cover part of it |

In the 19 files, look at each branch and error path of the code they cover, and add a test only when real input reaches it. Prefer a row in an existing `it.each`.

Possible bug to confirm: `ApiKeysSettings.vue` doesn't catch a failed `models.refresh()`, so after saving a key the user would see no error. If it can happen, make a ticket. Don't fix it here.

### 6. What the PR reports
- Each of the 19 files: kept, changed or trimmed, and why
- Deleted tests, each with its reason, and the covering test for duplicates
- Tightened tests, with what was broken to prove each one
- Number of tests and local run time, before and after. Before: 402 tests, about 25s of test time
- The seeds of the shuffled runs and their results
- Bugs found, with their ticket numbers

## Edge cases
- The covering test is in a file owned by #446 or #452 to #456: that ticket could delete it. Keep the copy here, unless the other one is already on `main` and the PR says so
- `projectsApiMock.ts` or `projectsStoreHarness.ts` changes: also run the five component and view tests that import them, which #453 owns: `DashboardOpenTabModal`, `MessageBanners`, `lanePromptMarker`, `MachineSettings` and `BoardView`. If one breaks, change the helper so that it doesn't
- `main` gains store tests while this is open: merge `main`, and audit only the 19 files as they were. New tests are kept
- A weak test turns out to hide a real bug: make a ticket. Don't loosen the test to fit the bug, and say so in the PR

## Acceptance criteria
Those on the ticket, plus:
- [ ] `bunx vitest run src/stores --sequence.shuffle.tests` passes with seeds 1 to 5
- [ ] Each changed file also passes when run alone
- [ ] The checks in section 3 are tightened, or the PR says why not
- [ ] Each case in section 5 has a test, or the PR names the test that covers it or says why it can't happen

## Out of scope
As on the ticket. Speed is not a goal here: no test in these files is slow.

## Decisions
- PRD needed: the change spans 19 files and leaves choices open about what counts as junk
- Order dependence is part of this ticket: a test that needs an earlier test can't be trusted, and deleting tests would break it
- `setTimeout(0)` helpers stay, for the reason in section 4. The ticket's line about fixed waits means waits that guess how long something takes
- Vitest keeps running tests in file order by default: `vite.config.ts` belongs to #446. The shuffled runs are a check for this PR
- All the files here reset mocks with `vi.resetAllMocks()`. In Vitest 3.2.6 it puts back the defaults in `projectsApiMock.ts` instead of dropping them, so no file has to set them again
- A failed model check has no test, because it can't happen: the main process turns each failed source into an empty list, and the web app has no model detection. For the same reason the possible bug in `ApiKeysSettings.vue` got no ticket
- `mockEntityWrites` now treats a missing wait and an empty one as the same, as `electron/storage/` does
- `blocks a lane where nothing runs` was deleted: `src/shared/laneRunner.test.ts` covers every combination and is on `main`. #454 owns that file, so check it is still there before merging
