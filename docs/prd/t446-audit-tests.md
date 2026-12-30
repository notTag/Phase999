# PRD — #446 Audit tests: the slowest and flakiest files

Branch `t446-audit-tests` · worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t446`

This PRD adds to the ticket: the ticket has the measurements, the file list and the acceptance criteria. Where the two differ, the PRD wins. Written from the code at `d6600044`.

## Design
Not needed: only tests, test helpers and check scripts change. Nothing the user sees or interacts with does.

## What we're building
An audited, faster and stable version of the 14 test files this ticket owns. Every test left in them can fail for a real reason, and none depends on how busy the machine is or where the temp folder is.

## Who it's for
- The user, who waits on CI and re-runs it when a test fails for no reason
- The agents that run the suite in their worktrees, often several at once on the same Mac

## Problem it solves
- A red run doesn't mean broken code: three local runs had 8, 12 and 14 failures, and CI has needed a second attempt
- The suite takes 108s in CI and 4 to 5 minutes on a busy Mac
- Tests that can't fail cost time and hide missing coverage

## How it should work

### 1. Which tests stay
Read the code a test covers before judging it. Then, in this order:

| The test | Do |
|---|---|
| Compares a value with itself, or with the constant or formula it was built from | Delete, or rewrite it with a literal expected value if the behavior is real |
| Only checks what its own mock or fixture returns | Delete, or rewrite it to check what the app does with that value |
| Sets up a state no caller, saved data or outside input can produce | Delete. The PR says what prevents the state |
| Repeats another test: same branch, same kind of input | Keep the clearer one. The PR names it |
| Covers real behavior, but would pass if that behavior broke | Tighten |
| Anything else | Keep |

- Unsure whether a state is reachable: keep the test. Old databases, hand-edited files, API answers and a second window are all reachable
- A test that names a ticket (`#341`) guards a past bug. Delete it only if another test fails when that bug comes back
- The same test running on SQLite and on the API is not a duplicate
- To prove a tightened test, break the code it covers, see the test fail, and undo the break. The PR lists what was broken for each
- Missing edge cases: look at each branch, error path and limit in the code these files cover. Add a test only when a real input reaches it. Prefer a row in an existing `it.each`

### 2. Flaky tests
Fix the cause. Causes marked "likely" were read from the code, not reproduced: confirm them first.

| Test | Cause | Fix |
|---|---|---|
| `floatingPromises`, whole main process | Type-checks the program inside a test | Section 3 |
| `floatingPromises`, "finds a path check…" | Loads TypeScript's full standard library for four lines of code (likely) | Give the example its own small `Promise` declaration and no standard library |
| `web/server`, "answers an oversized body…" | Builds and sends 141 MB, because the limit is fixed | Let `startWebServer` take the body limit as an option, 140 MB by default. The test uses a small one. Also test that a body exactly at the limit is accepted |
| `storage/backend`, "saves the default orchestrator prompt once…" | `connect` gives every test the 300ms limit that only "a server that does not answer" needs | Use the normal limit everywhere else |
| `api-cli`, "refuses a broken config…", both scripts | Starts Node three times in one 5s test (likely) | One test per refusal |
| `ticketWorktree`, "makes worktrees from one shared fetch…" | Clones twice before every test, then makes four worktrees (likely) | Copy a template made once, as `release.test.ts` does. Keep at least three overlapping launches |
| `sshHosts`, "clones origin into a missing path…" | Three remote runs, each starting many processes, in one test (likely) | Split into clone, reuse and failed clone |
| `storage/storage`, "adds the next lane column…" | Not known. It ran out of time in CI | Time its steps first. The other "adds the … column" tests follow the same pattern, so fix the shared setup |
| `ipcHandlers`, "workflow:activate keeps prompt edits…" | Not known | Reproduce under load, then fix |
| `LaneSettingsModal`, "drops text being typed…" | Not known. It mounts the whole modal, about 0.9s even in CI | Find what makes mounting slow. All the file's tests pay for it |

**Temp folder inside a checkout**
- `backgroundAgent`: name the fake CLI `cli.cjs`, so the `"type"` of a surrounding `package.json` doesn't matter
- `sshHosts`: set `GIT_CEILING_DIRECTORIES` for the two tests with a non-git folder, as the last test in `ticketWorktree.test.ts` does

**Fixed waits**
- `agentRun:229` and `:243`: have the child write a marker file after it prints the error, and wait for the file before killing it
- `ipcHandlers`, 13 waits of 2ms: they make the next publish get a later timestamp. Replace them with one helper that waits until the clock shows a new millisecond. Fake timers don't work here, because in the `api` project the server sets the time
- `ipcHandlers:1815`: use `vi.waitFor`, advancing the fake timer in its callback

### 3. The floating promise check
- Move the check to a script that `bun run typecheck` runs in place of `tsc -p tsconfig.electron.json --noEmit`. It builds the program once and reports both type errors and floating promises, so CI doesn't load it twice
- It must still print type errors with file and line, and exit non-zero on either kind
- The test of the rule on example code stays in `floatingPromises.test.ts`. Add examples for the forms the rule accepts (`await`, `void`, assignment, `.catch`, `.then` with two handlers) and one it rejects (`.then` with one)
- Update `docs/storage-seam.md`, which names the test as the guard

### 4. Speed
CI time on `main` at `d6600044`, in seconds of test time. The whole suite is 193, spread over parallel workers, plus about 90 of loading and setup.

| File | SQLite or only run | API |
|---|---|---|
| `ipcHandlers` | 8.2 | 27.5 |
| `storage/storage` | 13.1 | 27.0 |
| `release` | 15.1 | |
| `LaneSettingsModal` | 10.8 | |
| `web/server` | 2.2 | 8.5 |
| `pt` | 8.2 | |
| `floatingPromises` | 5.1 | |

- No single file sets the 108s: the workers are busy throughout. So the total has to fall, by roughly a third including loading. The API run is the largest part
- Work in this order, and measure after each step:
	1. **Reset between API tests.** `clear` in `scripts/lib/test-api.mjs` lists and truncates every table after every test. Try deleting rows instead, reading the table list once, and `synchronous_commit = off` on the test database. Each test must still start from an empty database
	2. **`release`.** 37 calls run a full release against a copied repository. Tests of one decision should call the function that decides. Keep real git for tags, pushes, resuming and a moved `origin/main`
	3. **Setup in `storage/storage`, `ipcHandlers` and `LaneSettingsModal`.** Build only what the test needs
	4. **Vitest settings** in `vite.config.ts`, such as `pool: 'threads'`, only if the target isn't met. Every file must still run on its own
- Don't share a database, repository or folder between tests to save time, unless no test changes it
- This ticket also owns `vite.config.ts`, `scripts/lib/test-api.mjs` and `electron/storage/testing/`. #452 to #456 use them but should not change them

### 5. What the PR reports
- Each of the 14 files: kept, changed or trimmed, and why
- Deleted tests, each with its row from the table in section 1, and the covering test for duplicates
- Tightened tests, with what was broken to prove each one
- Number of tests and run time before and after, in CI and locally
- The result of each of the five runs in a row, and of the run with `TMPDIR` inside the checkout
- Bugs found, with their ticket numbers

## Edge cases
- The covering test is in a file owned by #452 to #456: that ticket could delete it. Keep the copy here, unless the other one is already on `main` and the PR says so
- A fix needs a change in app code: allowed only to make it testable, with the same behavior by default. Section 2 needs one, the body limit
- A flaky test turns out to show a real bug: make a ticket for it. Don't loosen the test, and say in the PR what stays flaky until then
- "Busy machine" for the five runs: another full `bun run test` running in a second checkout at the same time. Stop it afterwards

## Acceptance criteria
Those on the ticket, plus:
- [ ] `bun run typecheck` fails, naming the line, when an `await` is removed from a main process call, and when a type error is added
- [ ] Every test file this ticket changes also passes when run alone

## Out of scope
As on the ticket.

## Decisions
- PRD needed: the change spans 14 files and leaves choices open about what counts as junk and how to fix each flaky test
- The floating promise check moves to `typecheck`, because that already loads the program and CI runs it on every pull request. `bun run test` alone no longer catches one
- The 2ms waits become a wait for the clock, not fake timers, because the API server has its own clock
- 75s stays a target, not a gate, as the ticket says. The files here are about 130 of the 193 seconds of test time, so it may be out of reach without #452 to #456 or the Vitest settings
- When a test's value is unclear, it stays: a useless test costs seconds, a lost one can let a bug through
- Vitest keeps its default setting. The CI step took 108.3s before, then 93.9s and 69.4s in two runs with almost the same tests, so CI timing varies too much between runs to say the 75s target is reliably met. `threads` took 75.8s in its one CI run, so its gain is not proven, and the fourth of five local runs failed in `userDataMigration` ("refuses an override folder whose database still has the old name"): `lsof` said another process had the test's database open. That did not happen in six full runs on the default setting. The cause is not known; two attempts to reproduce it outside the suite failed. Find it before trying `threads` again
- `release` keeps real git in every service test: the decisions already have their own table of tests, and each remaining test checks tags, pushes, resuming or a moved `origin/main`
- The test databases turn `synchronous_commit` off and are emptied with deletes: every foreign key cascades or clears, and no trigger adds a row when one is deleted, so every table ends empty in any order. The reset locks every table first, so it waits for a write still running on the server, as `TRUNCATE` did
- Migration tests copy one seeded database file. Opening a database took 10 to 15ms, and turning disk syncs off did not change that, so the app's open path stays as it is
- One git config for all tests turns off signing, automatic maintenance and disk syncs, so a developer's own git settings can't change a result
- The five full runs ran one at a time with two workers on a Mac already under load, not beside a second suite, because other tickets shared the machine
