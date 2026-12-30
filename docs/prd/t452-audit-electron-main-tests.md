# PRD — #452 Audit the remaining Electron main process tests

Branch `t452-audit-the-remaining` · worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t452`

This PRD adds to the ticket, which has the file list, baseline numbers and acceptance criteria. Where the two differ, the PRD wins. Written from the code at `7cef8099`.

## Design
Not needed: only tests change. Nothing the user sees or interacts with does.

## What we're building
An audited version of the 44 test files under `electron/` that #446 doesn't own. Every test left in them can fail for a real reason, and none waits a fixed time or depends on a short limit.

## Who it's for
- The user, who needs a green run to mean the app works
- The agents that run the suite in their worktrees, often several at once on the same Mac

## Problem it solves
- Tests that can't fail hide missing coverage
- Fixed waits and 1s limits pass on a quiet machine and can fail on a busy one. Nothing here is known to be flaky yet, so this prevents failures rather than fixing one

## How it should work

### 1. Which tests stay
Use the table and rules in section 1 of #446's PRD, `docs/prd/t446-audit-tests.md` on branch `t446-audit-tests` (`git show t446-audit-tests:docs/prd/t446-audit-tests.md`). If it has merged, read it on `main`. When unsure, keep the test.

Go through the files in this order, so the riskiest get the most attention:
1. `storage/` (`stateRepository`, `apiStorage.api`, `startRequests`, `laneRunners`, `ticketWaits`, fixtures) and `userDataMigration`: these protect saved data
2. Files that start, stop or move agents: `startQueue`, `terminalLaunch`, `terminalTabClose`, `agentSessionKill`, `laneScripts`, `launchers`, `ticketWorktree.*`, `passingFailure`
3. The rest

### 2. Timing fixes
| Test | What happens now | Change |
|---|---|---|
| `ticketWorktree.fetch`: five tests with a ref-lock failure | Each sleeps the real 250ms, or 250 + 750ms: 2.75s together, nearly all of the file's 2.8s | Mock `setTimeout` from `node:timers/promises` with `vi.mock`, and check the delays asked for are 250 and 750 |
| `passingFailure`: "…ran out of ref-lock retries" | Sleeps 1s the same way | Same mock |
| `machines`: "keeps both machines when two saves overlap (#341)" | Waits 2ms on each read and write | Give way with `setImmediate` instead of a timed wait. Prove it by removing the queue (`oneAtATime`) from `saveMachine` |
| `apiStorage.api:159`: "does not lose a change that lands while the state is being read" | Holds the answer 50ms and assumes the change event has arrived | Hold the answer until `window.hasExternalChanges()` is true, then let it end. The read clears the mark before it asks the server, so a true value means the event arrived |
| `apiStorage.api:245`: "settles only after every write has been answered…" | Delays every answer 100ms | Hold the answers until the test releases them. Check that `settled()` is still pending before the release, which the test doesn't check now |
| `laneScripts:140`, `:146` and the `vi.waitFor` calls in `apiStorage.api` with no limit | Give up after 1s | Give them an explicit limit of 10s, below the limit of the test itself |
| `githubRequest`: "a stalled connection is cut after 10s…" | Uses a real 20ms limit | Keep. Nothing races it: the request can only end by the abort |

- **Fake timers don't reach the ref-lock sleep.** Tried on Vitest 3.2.6: after advancing 5s the fetch had still run only once. Don't spend time on them. The module mock wasn't tried on this module, but `stateRepository.test.ts` mocks `node:crypto` the same way. If it doesn't work, pass the sleep in, as `agentRun.ts` does, with the same delays by default
- `flushMicrotasks` in `ticketWorktree.fetch` is not a timed wait. Keep it

### 3. Tests to tighten
Read from the code. Confirm each by breaking the code first.

| Test | Gap | Change |
|---|---|---|
| `autoUpdate`, both tests | Neither checks the failure is logged, so an empty handler would pass | Check `console.warn` got the error's message |
| `autoUpdate`, error event | Doesn't wait for the check it started | Await it |
| `promptProposals`, "…no commit or no git" | With the temp folder inside a checkout, the "no git" folder is inside a repository, so that case isn't tested. It passes anyway | Set `GIT_CEILING_DIRECTORIES`, as the last test in `ticketWorktree.test.ts` does |

Not weak, keep as they are:
- `pageGone:36` and `:75`: `not.toThrow()` stands beside checks on the listener and on `off`
- `trustedSender:15` and `:23`: the function's only result is to throw or not, and the same file covers the refusals

### 4. Speed
No target. `userDataMigration`, `releaseHost` and `promptProposals` are slow because they use a real database, login shell and git. That is what they test, so don't replace those with mocks. Build a shared starting folder once and copy it per test only if it keeps each test independent and is a small change.

### 5. What the PR reports
- Each of the 44 files: kept, changed or trimmed, and why
- Deleted tests, each with its row from #446's table, and the covering test for duplicates
- Tightened tests, with what was broken to prove each one
- Number of tests (as Vitest counts them) and run time before and after. Say how loaded the machine was, because the baseline was taken under load
- Bugs found, with their ticket numbers

## Edge cases
- A covering test is in a file another audit ticket owns: that ticket could delete it. Keep the copy here, unless the other one is already on `main` and the PR says so
- `lanePromptFolder` runs on SQLite and on the API: a change to it must pass on both
- `storage/schemaFixture`, `stateFixture` and `fingerprintFixture` write snapshots the Go tests read. If a snapshot changes, run `go test ./...` before keeping it. A changed snapshot without an app change is a mistake
- `userDataMigration` "refuses while another process has the old database open" runs on macOS only and CI is Linux, so run it locally
- A test turns out to show a real bug: make a ticket for it. Don't loosen the test
- A break made to prove a test must be undone: check `git diff` shows no app code change before each commit, other than one that only makes code testable

## Acceptance criteria
Those on the ticket, plus:
- [ ] No test in these files waits for a fixed time, except the 20ms limit in `githubRequest`
- [ ] The retry tests check the 250 and 750ms delays without waiting for them
- [ ] Every changed file also passes when run alone, and with `TMPDIR` inside the checkout

## Out of scope
As on the ticket.

## Decisions
- PRD needed: the change spans 44 files and leaves choices open about what counts as junk and how to fix each wait
- Mock the sleep rather than add a parameter to `freshMainRef`: no app code changes, and the test can check the delays
- 10s for polling limits: long enough for a busy Mac, and a real failure still ends well inside the 15 to 30s test limits. Tests that use the default 5s test limit need a longer one too
- `pageGone` and `trustedSender` stay, though the ticket lists `pageGone` as a lead: reading the code showed they check real behavior
- The module mock of `node:timers/promises` works, so nothing is passed in and no app code changed
- The API tests that waited 1s for a lost answer now end that request themselves, with the app's normal 30s limit: a 1s limit also applied to the setup, which a busy Mac can miss
- The 500-project scan stays, though it is slow: it is the only test with more folders than a process may have open by default
- `invalidPatchError` stays: nothing else checks that text
- The API tests also ran locally, on a throwaway Postgres in the scratch folder, because Docker was down
- Not covered here: `detectModels` as a whole, because it runs whichever `opencode` is installed on the machine
- `userDataMigration` stays as it is after its one failure in #446's trial of Vitest threads: with threads, a child started by another test file briefly inherits the test's open database, and `lsof` can report it. With the default pool each file has its own process, so no other file's child can
