# PRD: Retry failed saves, and run side effects right away (#350)

Required: yes. It changes how every whole-state save behaves and touches about eight places.

This PRD is the spec. Where it differs from the ticket, the PRD wins.

## Design
Not needed: no control, text, layout or styling is added or changed. Only when existing feedback appears, and what happens when a save fails.

## What we're building
- A failed whole-state save is tried two more times. If the third try fails too, the failure is logged and the error banner shows
- Side effects next to those saves (emit, local reset, focus move, notice) run right away instead of waiting for the save, and stay if it fails
- A resized lane keeps its dragged size when the save fails
- The error from adding a scan folder is no longer cleared by the scan that follows

## Who it's for
Anyone using the board or dashboard while another program (an agent, the `sqlite3` CLI, a second window) is writing to the same database.

## Problem it solves
`store.persist` catches errors and returns `false`. Some callers wait for the save, so the UI feels slow. Others ignore the result, so a resized lane jumps back or an error disappears.

## How it should work

### Retry, in `src/stores/projects.ts`
- One small helper sends a state to `phase999Api.saveProjectState`, up to 3 tries in total, with no delay between them
- `writeState` uses it for both of its calls: the edit, and the follow-up write for a checklist an agent completed
- Each try sends the same, already built state. Never run the update function again: a toggle would flip back
- No new try starts once the save has taken 15 seconds. The API backend waits 30 seconds for an answer, and a save that timed out may have been stored
- All tries stay inside the same `saveQueue` link. `refresh` waits in that queue, so no newer read can land between tries and be overwritten
- `undo` runs once, after the last failed try
- After the last failure: one `console.error` with a short message and the error. Never log the state. Then rethrow, so `persist` shows the banner and returns `false` as today
- A save that succeeds on try 2 or 3 logs nothing and shows no error

### Callers
| Where | Change |
|---|---|
| `BoardFilters.vue` `hideControl` | Emit `filterControlHidden` right away |
| `DisplaySettings.vue` `toggleFilterControlOnBoard` | Same, only when hiding |
| `PromptProposals.vue` `dismiss` | Show and focus the result message right away |
| `PromptProposals.vue` `showDismissed` | Clear the old message right away. The focus move waits for a successful save |
| `githubSync.ts` `fetchGithub` | Set the notice once the fetch has returned, before awaiting the save |
| `useLaneResize.ts` `endLaneResize` | End the drag right away. Keep the new width on screen until a save succeeds |
| `useLaneHeightResize.ts` `endLaneHeightResize` | Clear `unsavedWeights` only when the save returned `true` and is still the latest |
| `DashboardView.vue` `addAndScan` | If adding failed, put its error back after the scan, unless the scan set its own. `store.addScanDirectory` has to return the result |

### Lane sizes
- `useLaneResize` gets an `unsavedWidths` map, working like `unsavedWeights`: read before the saved width, included in the next resize's save, cleared when the latest save succeeds
- Both composables' `savePreferences` type becomes `Promise<boolean>`
- Kept sizes are dropped when the board switches to another project. `BoardView` is reused between projects and lane ids such as `prd` repeat, so they would otherwise show, and be saved, on the wrong board
- `BoardView` holds both maps, so the sizes stay while the graph or the launch queue is open

### Left as it is
- `LaneSettingsModal.vue` `saveOrchestratorPromptAsAppDefault` keeps waiting: clearing the lane's prompt early could lose its text
- `endHeadlessOrchestrator` and `endHeadlessOrchestratorScript` still report the run as ended. The agent really has stopped; the retry, log and banner cover the unsaved status
- `startHeadlessOrchestratorScript` still saves the run before starting the script. Agent start timing doesn't change
- `removePendingDirectory` and the theme picker already act right away
- `scan`'s "Scan found N projects" stays: it is true even if the result wasn't saved
- Auto-Run defaults, lane chips, card fields, lane and ticket modal fields, `toggleLaneVisibility`, `saveSessionWindows`: no side effect

### Out of scope
- Ticket, lane, project and workflow edits (`updateBoard`, `updateWorkflowLane`, `updateProject`): other write paths, no retry
- Undoing a side effect after a failed save

## Cases
| Case | Expected |
|---|---|
| Save works first time | 1 call, no log, side effect ran once |
| Fails once or twice, then works | 2 or 3 calls, no log, no banner, `save` returns `true` |
| Fails 3 times | 3 calls, 1 log, banner, `save` returns `false`, state unchanged |
| `undo` given and all tries fail | `undo` runs once |
| Edit saved, follow-up write fails 3 times | The edit stays, 1 log, banner |
| A second save is made during the retries | It waits, then builds on the result of the first |
| A toggle (`toggleHidden`) fails once | It is flipped once, not twice |
| Hiding a filter control, save fails | Its filter is cleared, the control stays visible, banner |
| Showing a filter control | Nothing emitted |
| Dismissing a proposal, save fails | The message shows and has focus, the proposal stays, banner |
| Two quick dismissals | Both saved, as today. The last message shows |
| "Show dismissed", save fails | Old message gone, focus stays on the button |
| GitHub refresh, fetch fails | Error, no success notice, as today |
| GitHub refresh, save fails | Notice and error banner both show |
| Lane width or height, save slow | The new size stays on screen, no jump. Moving the pointer after release does nothing |
| Lane width or height, save fails | The size stays until the project is switched or the page reloads. The next successful resize of the same kind (width or height) saves it too |
| Resize A fails, then resize B of another lane works | Both sizes saved |
| Second resize while the first is saving | The first save finishing doesn't drop the second size |
| Project switched with a kept size, or while a resize is saving | The other project's lanes keep their own sizes |
| Released at the starting size | Nothing saved |
| Adding a folder fails, scan works | The add error shows next to the scan notice |
| Adding a folder fails, scan fails too | The scan's error shows |
| Adding a folder fails, scan is cancelled | The add error and "Scan cancelled." both show |
| Database locked throughout | Each try can wait up to 5 seconds (`busy_timeout`), so the banner can take about 15 seconds. Accepted |
| API server doesn't answer | One try of 30 seconds, 1 log, banner |
| Lane size kept after a failed save, then another view opened and closed | The size is still there |

## Execution plan
1. Merge `origin/main` into `t350-side-effects-run`. It has moved on and touches `BoardFilters.vue`
2. Add the retry helper and its tests in `projects.test.ts`
3. Change the callers in the table, one test each
4. Update tests that expect the old behaviour: `BoardFilters.test.ts` and `DisplaySettings.test.ts` (no emit after a failed save), `useLaneResize.test.ts` (drag still active during the save)
5. Run the full test suite, type check and lint

### Tests
- Per changed caller: reject `saveProjectState` every time through the real store, then assert the side effect ran once, 3 tries, 1 log. Silence `console.error` with a spy and restore it
- `showDismissed`: the side effect is clearing the message; also assert focus didn't move
- `endHeadlessOrchestrator`: with a failing save, still returns ended, 3 tries, 1 log
- Retry: the cases above for success on try 2, toggle, `undo` and the follow-up write
- Lane sizes: kept after a failure, saved with the next resize, dropped on project switch
- Put "#350" in new test names

## Questions a developer might have
- Delay between tries? No. SQLite already waits up to 5 seconds for a lock
- Retry every error? Yes, within the first 15 seconds. Telling them apart isn't worth it, and a permanent error fails again at once
- Write the log to a file? No. `console.error`, like the app's other logs
- New error text? No. The banner keeps the original error message
- Turn the side effect back? No, the user decided it stays

## Decisions
- User: after the last failed retry, the side effect stays, the failure is logged and the banner shows
- User: the side effect runs right away, without waiting for the save
- Ticket Points agent: in `showDismissed`, only the focus move waits, because the restored proposals appear once the save returns
- PRD agent: `fetchGithub` keeps its notice after a failed save, because the user's rule names notices. The banner next to it says the save failed
- PRD agent: `addAndScan` still awaits the add before scanning, because the scan reads the saved folder list
- PRD agent: a resized lane keeps its size after a failed save. Jumping back would undo what the user did
- PRD agent: the two "stopped" callers need no change beyond the retry, because the agent has in fact ended
- PRD agent: no Design lane, for the reason under Design
- In Development agent: both resize composables share `useUnsavedLaneSizes.ts`, because keeping, saving and dropping unsaved sizes is the same for widths and heights
- In Development agent: a drag still in progress also ends when the board switches project, so it can't be saved on the other board
- Merge Request Review agent: retries stop after 15 seconds, because three API timeouts would hold up every later edit for 90 seconds and send a possibly stored save again
- Merge Request Review agent: `BoardView` holds the unsaved lane sizes, because opening the graph or queue view removes `BoardLanes` and lost them

## Branch
`t350-side-effects-run`, worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t350`
