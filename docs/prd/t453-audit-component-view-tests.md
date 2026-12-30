# PRD — #453 Audit the component and view tests

Branch `t453-audit-the-component` · worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t453`

This PRD adds to the ticket: the ticket has the baseline, the file list and the acceptance criteria. Where the two differ, the PRD wins. Written from the code at `7cef8099`.

## Design
Not needed: only tests change.

## What we're building
An audited version of the 53 test files in `src/components/` and `src/views/` (all but `LaneSettingsModal.test.ts`, which #446 owns). Every test left in them fails when the behavior it names breaks.

## Who it's for
- The user, who relies on a green run before merging
- The agents that change the UI and read its tests to learn what must not break

## Problem it solves
- Tests that can't fail hide missing coverage and cost reading time on every change
- These tests guard what the user clicks: starting agents, closing tabs, editing tickets and prompts. A gap here can lose typed text or start the wrong thing
- Waits with a short time limit can fail on a busy machine for no real reason

## How it should work

### 1. Which tests stay
Read the code a test covers before judging it. Same rules as #446 and #454, in this order:

| The test | Do |
|---|---|
| Compares a value with itself, or with the constant or formula it was built from | Delete, or rewrite it with a literal expected value if the behavior is real |
| Only checks what its own mock or stub returns | Delete, or rewrite it to check what the component does with that value |
| Sets up a state no user action, saved data or outside input can produce | Delete. The PR says what prevents the state |
| Repeats another test: same branch, same kind of input | Keep the clearer one. The PR names it |
| Covers real behavior, but would pass if that behavior broke | Tighten |
| Anything else | Keep |

- Unsure whether a state is reachable: keep the test. Old databases, API answers, a second window and a refresh while typing are all reachable
- A test that names a ticket (`#410`) guards a past bug. Delete it only if another test fails when that bug comes back
- A test of a shared function in `src/shared/` (#454) or a store (#455) does not replace a test here that the component uses the result: shows it, disables a button, emits it. Delete the test here only if it checks nothing beyond the function's own result
- To prove a tightened test, break the code it covers, see the test fail, and undo the break. The PR lists what was broken for each

### 2. Checks particular to components
| The test checks | Do |
|---|---|
| Focus, `aria-*`, labels and announcements | Keep: keyboard and screen reader behavior is real behavior |
| Text the user reads, such as an error or a question | Keep when it tells the user what happened or will happen. Delete when it only copies a static label nothing depends on |
| Order or place of controls | Keep when a ticket or PRD asked for it, or when a wrong order would mislead |
| That something is absent | Keep only if a sibling test shows the same selector finds it when present. If not, pair them |
| That an old control is gone ("no longer has the body checkbox") | Delete when nothing in the code could bring it back |
| That an event was emitted | It must check the payload, when there is one |

### 3. Known weak spots
| Test | Do |
|---|---|
| `laneRunnerControls.test.ts:204`, `toBeDefined()` on the emitted choice | Expect the whole choice in each row, with literal values. The dialog emits the same fields whichever runner is set, so most rows may match: that is fine |
| `PromptRulesEditor.test.ts:65`, `toBeTruthy()` on `saveGlobal` | Expect `[[['new global']]]`. Other tests in the file already fail when the payload is wrong, so this is for clarity |
| `InfoTip.test.ts:20`, `toBeTruthy()` | Keep: without it, two missing ids would match each other |
| `AutoRunConfirmModal.test.ts:171`, `toBeDefined()` | Keep: it shows the checkbox is there before its default is checked |
| `TitleTooltip.test.ts:150`, `not.toThrow()` | Keep: the next line checks the result |

### 4. Waits
| Test | Do |
|---|---|
| `PromptProposals.test.ts:213`, 0ms `setTimeout` as a slow save | Use promises the test resolves itself, so the second dismissal starts while the first save is open. Then `:220` needs no `vi.waitFor` |
| `WorkflowsSettings.test.ts:194`, `:269`, `:446`, `vi.waitFor` with the 1s default | Use `flushPromises()`: the stores are mocked, so nothing waits for real time. If one can't, give `waitFor` a longer limit and say why in the PR |
| `PageFind.test.ts:34` and `:235`, `setTimeout` | Keep: they run on fake timers |

### 5. Missing cases
Found for this PRD by breaking the code and running every test under `src/`. No test failed for these, so start here:

| Code | Untested behavior |
|---|---|
| `WorkflowMoveDialog.vue` | Picking another lane confirms that lane. Today only the default lane is tested, so tickets could go to the wrong one. Also: a click on the backdrop cancels |
| `boardFormat.ts`, `isTextFieldPaste` | A paste into a text field with text on the clipboard stays a text paste. Without text, or outside a text field, it is a file paste |
| `boardFormat.ts`, `formatDate` and `formatDateTime` | A value that is not a date is shown as it is |
| `MessageBanners.vue` | × clears the error, and × clears the notice. Only failed starts are tested |
| `useLaneResize.ts` | A press with another button starts nothing. Releasing at the starting width saves nothing. The width stays within its limits |
| `useFloatingMenu.ts` | A menu opened near the right or bottom edge moves back inside the window. Resizing the window closes it. happy-dom has no layout, so set `offsetWidth` and `offsetHeight` in the test |

- Already covered, don't add a copy: a failed Go to tab shows its error (`TicketModal.test.ts`), and a press or wheel outside a menu closes it (`LaneContextMenu.test.ts`, `TicketContextMenu.test.ts`)
- New tests go in the existing test file of that code
- For the other files, look at each branch, error path and limit. Add a test only when a real input reaches it. Prefer a row in an existing `it.each`

### 6. Speed
- No target. `TicketModal.test.ts` is the slowest because each test mounts the whole modal. Speed it up only where a test mounts more than it needs and still tests the same thing
- Don't share a mounted component between tests to save time

### 7. Order of work
1. List the test files again and add any new ones from `main`
2. Measure before: three runs in a row of the 53 files
3. Sections 3 to 5
4. The largest files: `TicketModal`, `AutoRunConfirmModal`, `WorkflowsSettings`, `OpenTabModal`. Compare the pairs that cover similar code: `OpenTabModal` with `DashboardOpenTabModal`, `BoardFilters` with `useBoardFilters`, and `TicketModal` with `TicketModalGoToTab`
5. The other files
6. Merge `main`, check that each covering test for a deleted duplicate is still there, measure after with three runs, then run the full checks

### 8. What the PR reports
- Each file: kept, changed or trimmed, and why
- Deleted tests, each with its row from section 1 or 2, and the covering test for duplicates
- Tightened tests, with what was broken to prove each one
- Number of tests as Vitest prints it, and run time, before and after, from the three runs each
- Bugs found, with their ticket numbers

## Edge cases
- The covering test is in a file owned by #446, #452, #454, #455 or #456: that ticket could delete it. Keep the copy here, unless the other audit has already merged and kept it
- A missing case shows a bug: make a ticket, and don't add a test that expects the wrong behavior. Name the untested case in the PR
- The test count goes up: fine. Fewer tests is not a goal
- A file needs no change: say "kept" with a reason. Don't edit it to show work

## Acceptance criteria
Those on the ticket, plus:
- [ ] Every test file this ticket changes also passes when run alone
- [ ] The missing cases in section 5 have a test that fails when the code is broken, or the PR says why one can't be reached

## Out of scope
As on the ticket.

## Decisions
- PRD needed: the change spans 53 files and leaves choices open about which tests are junk
- Same keep-or-delete rules as #446 and #454, so the split audits judge tests alike
- Component tests stay when a shared function's own test covers the same rule, because only they show that the UI uses it
- No speed target: machine load explains much of the spread in the baseline
- When a test's value is unclear, it stays: a useless test costs seconds, a lost one can let a bug through
- `SUPPORT_PAYMENT_LINK` stays exported though no test imports it now: removing the export is an app change with no gain
- The Auto Run dialog test sets a lane model instead of expecting the app's default one, so a new default model doesn't break it
- README cleaning by DOMPurify has no test of its own: the escaping before it already turns every tag into text, so removing it changes nothing a test can see
- 19 files keep every test unchanged: each was read next to its code and no test in it met a delete or tighten rule. Their code was not broken to prove it
