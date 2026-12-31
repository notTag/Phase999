# PRD — #454 Audit the shared logic tests

Branch `t454-audit-the-shared` · worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t454`

This PRD adds to the ticket: the ticket has the baseline, the file list and the acceptance criteria. Where the two differ, the PRD wins. Written from the code at `7cef8099`.

## Design
Not needed: only tests change.

## What we're building
An audited version of the 40 test files in `src/shared/`, `src/services/` and directly in `src/`. Every test left in them fails when the behavior it names breaks.

## Who it's for
- The user, who relies on a green run before merging
- The agents that change this code and read its tests to learn what must not break

## Problem it solves
- Tests that can't fail hide missing coverage and cost reading time on every change
- This code decides when agents start, where tickets move and what agents are told. A gap here reaches the user's work
- Speed is not the problem: the 40 files take about 10s

## How it should work

### 1. Which tests stay
Read the code a test covers before judging it. Same rules as #446, in this order:

| The test | Do |
|---|---|
| Compares a value with itself, or with the constant or formula it was built from | Delete, or rewrite it with a literal expected value if the behavior is real |
| Only checks what its own mock or fixture returns | Delete, or rewrite it to check what the app does with that value |
| Sets up a state no caller, saved data or outside input can produce | Delete. The PR says what prevents the state |
| Repeats another test: same branch, same kind of input | Keep the clearer one. The PR names it |
| Covers real behavior, but would pass if that behavior broke | Tighten |
| Anything else | Keep |

- Unsure whether a state is reachable: keep the test. Old databases, hand-edited files, API answers and a second window are all reachable
- A test that names a ticket (`#234`) guards a past bug. Delete it only if another test fails when that bug comes back
- A store or component test that runs the same shared function is not a reason to delete the direct test here. Keep the direct one: it is faster and names the rule
- To prove a tightened test, break the code it covers, see the test fail, and undo the break. The PR lists what was broken for each

### 2. Prompt text tests
Mostly in `orchestrator.test.ts`, `agents.test.ts` and `nextLaneRules.test.ts`.

| The test checks | Do |
|---|---|
| An instruction agents rely on: who to message, what never to write or close, which database, project and lane, when to wait | Keep, even when it matches a whole sentence |
| That text is absent (`not.toContain`) | Keep only if the same text can appear in another case. Otherwise a rewording makes it pass forever: pair it with a case where the text is present |
| Wording with no effect on what an agent does | Delete |
| Wording that a snapshot also covers | Keep the named check if it guards an instruction. It says why the text matters, the snapshot doesn't |

- The three snapshots in `orchestrator.test.ts` stay. They show the reviewer every prompt change
- The frozen prompt hashes stay: they protect prompts already saved in users' databases
- Tests that read `SwimlaneAgentPrompt/` or `docs/prd/t390-release-lane-prompt.md` check real files, not fixtures. Judge them by the same table

### 3. Known weak spots
| Test | Do |
|---|---|
| `launchProblem.test.ts:77`, `toBeDefined()` | Expect the exact problem for each of its two runs |
| `agents.test.ts:695`, checks its own fixture | Remove the line, keep the test |
| `orchestrator.test.ts:287`, `toBeDefined()` | Remove the line: the next one fails too when the token is missing |
| `modalWidth.test.ts:56`, `not.toThrow()` | Keep: saving must survive a full `localStorage` |
| `swimlaneAgentPrompts.test.ts`, returns early for an empty file | 24 prompt files are empty today, so 24 of its tests check nothing. Leave empty files out of the list |

### 4. Missing cases
Checked for this PRD, so start from here:

| Code | Covered now | Missing |
|---|---|---|
| `attachments.ts` | `electron/ticketImages.test.ts` (#452): over the limit, unsupported file, a pasted JPEG | A file exactly at 20 MB and at 100 MB is accepted. Upper-case extensions, a name with no extension or only a leading dot, and the other pasted image types |
| `ipcError.ts` | `github.test.ts` and `ReleaseDialog.test.ts`: the wrapper with `Error:` | The wrapper without `Error:`, and a message that only mentions the wrapper later in its text |
| `laneStartRefusal` | `src/stores/startRequests.test.ts:189-192` (#455): every reason | Nothing. Don't add a copy |
| `withoutRefusalsOfStartedRuns` | `src/stores/startRequests.test.ts:250` (#455): a new run clears the refusal, a plain edit doesn't | A refusal stays when the ticket was already running before the edit, and goes when a second run replaces the first |

- New tests go in `src/shared/attachments.test.ts`, `ipcError.test.ts` and `startRequests.test.ts`. Pass byte counts to `assertSupportedAttachment`, no real files
- For the other files, look at each branch, error path and limit. Add a test only when a real input reaches it. Prefer a row in an existing `it.each`
- `startQueue.ts`, `apiKeys.ts`, `bridgeApi.ts`, `openInTargets.ts`, `orchestratorDefaultPrompts.ts` and `webBridge.ts` have no test file of their own. Check their callers' tests first. Types and constants need none

### 5. Order of work
1. `orchestrator`, `moveRules`, `agents` and `board`: 44% of the lines
2. The other 36 files
3. Missing cases
4. Merge `main`, check that each covering test for a deleted duplicate is still there, then run the full checks

### 6. What the PR reports
- Each of the 40 files: kept, changed or trimmed, and why. New files are listed apart
- Deleted tests, each with its row from section 1 or 2, and the covering test for duplicates
- Tightened tests, with what was broken to prove each one
- Number of tests as Vitest prints it, and run time, before and after. Before: 919 tests, 1.85s of tests, 10.1s in all. Give the 40 files and the new files separately
- Bugs found, with their ticket numbers

## Edge cases
- The covering test is in a file owned by #446, #452, #453, #455 or #456: that ticket could delete it. Keep the copy here, unless the other audit has already merged and kept it
- A missing case shows a bug: make a ticket, and don't add a test that expects the wrong behavior. Name the untested case in the PR
- The test count goes up: fine. Fewer tests is not a goal
- A file needs no change: say "kept" with a reason. Don't edit it to show work

## Acceptance criteria
Those on the ticket, plus:
- [ ] Every test file this ticket changes or adds also passes when run alone
- [ ] No snapshot changes, because no prompt text changes
- [ ] The missing cases in section 4 have a test, or the PR says why one can't be reached

## Out of scope
As on the ticket.

## Decisions
- PRD needed: the change spans 40 files and leaves choices open about which tests are junk
- Same keep-or-delete rules as #446, so the split audits judge tests alike
- Direct tests stay when a store or component test covers the same code, because the other audits may trim those
- Prompt checks are judged by whether an agent acts on the text, as the ticket asks
- No speed target: the files take about 10s, most of it loading
- Weak tests and missing cases were found by breaking each condition in the source one at a time, in a scratch copy, and running the 40 files. Breaks that change nothing a user or agent could see got no test
- `orchestrator.test.ts` now freezes the hash of all four default prompt versions. V3 and V4 shipped without one, so a change to them went unnoticed
- `ticketTracker.test.ts` looked only for the unquoted CLI path, which prompts don't contain today. It now looks for both the quoted and unquoted path, so either leaking to an SSH machine fails the test
- `isGithubUnreachableError` in `githubErrorMessage` has no test of its own: the wrapper is stripped to the same "Offline Mode" text without it
- `webBridge.ts` had no test through any caller, so it got its own file. `openInTargets.ts` got one for the terminal fallback. `startQueue.ts`, `apiKeys.ts` and `bridgeApi.ts` hold only types and constants, and `orchestrator.test.ts` covers `orchestratorDefaultPrompts.ts`
