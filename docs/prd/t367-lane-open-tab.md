# PRD — #367 Open tab button on every swimlane

Branch `t367-add-an-open` · worktree `.worktrees/t367`

## Verdicts
- PRD required: yes. New control on every lane, plus a filter whose edge cases need settling before development
- Next lane: Design (Next Lane rule 1)

## Design
Needed: it adds a button to every lane heading and names the lane in the modal.

## What we're building
A `>_` button in each lane heading, directly left of Auto Run. It opens the board's Open Tab modal limited to that lane: the project's Lead, that lane's orchestrator and the running sessions of the tickets in it.

## Who it's for
Someone running agents in many lanes of one project.

## Problem it solves
The header's Open Tab button (#336) lists every running session of the project. Finding one lane's agents means scanning the whole list.

## How it should work

### Button
- On every lane heading, including Unassigned (shown as "No status") and lanes with no tickets
- Hidden when `phase999Api.canFocusTerminalTab()` is false, like the header's button
- Suggested tooltip: "See and jump to this lane's running agent tabs". Suggested accessible label: "Open tabs in <lane name>"

### Modal
- Same modal, sections, row details and messages as the header's, and it names the lane
- Lead orchestrator: the project's one Lead, with the same states and Run button as today
- Lane orchestrators: only this lane's, in a tab or headless
- Ticket tabs: only sessions of tickets currently in this lane, most recently moved first
- The board's search and assignee filters don't affect the list, as with the header's modal

### States
| State | What shows |
|---|---|
| Just opened | "Checking…" in each section |
| Lane orchestrator not running | "None active" |
| No running ticket sessions in the lane | "None active" |
| A terminal didn't list its tabs | Existing "Couldn't check" message, plus any rows found |
| This lane's headless orchestrator couldn't be checked | "Couldn't check" under Lane orchestrators |
| Another lane's headless orchestrator couldn't be checked | Nothing: it doesn't concern this lane |
| Clicked tab is gone | Modal stays open, existing message under that row |

### Closing and keyboard
- ×, Esc and a backdrop click close it, as today
- Focus returns to the lane button that opened it. The header's button still gets focus back when it opened the modal

## Acceptance criteria
- Every lane heading has an open tab button directly left of its Auto Run button, including Unassigned and lanes with no tickets
- The open tab button should open the open tab modal but only show the agent session list, orchestrator agent and lead orchestrator associated with that swimlane, as described under Modal
- The modal names the lane it is limited to
- Two lanes with the same name share an orchestrator tab title: each lane's modal still shows that tab
- A failed check of another lane's headless orchestrator shows no error in this lane's modal
- A ticket whose lane no longer exists is listed under Unassigned, matching the lane shown on its row
- The header's Open Tab button still shows the whole project, and its existing tests pass
- The button is hidden where the header button is hidden
- The button has a tooltip and an accessible label naming the lane. Double-clicking it doesn't start a new ticket
- Closing the modal returns focus to the button that opened it
- At the minimum lane width (200px) the name truncates and all heading buttons stay visible, including with the unseen-results badge showing
- Row clicks, "Checking…" and "Couldn't check" behave as in the header's modal

## Implementation pointers
- **Start point:** #366 (PR #382) is merged and main is merged into this branch. It moved the modal shell to `src/components/OpenTabDialog.vue` and the rows to `OpenTabRows.vue`, and gave `checkOpenSessions` a third `tabCheck` parameter. `OpenTabDialog` hard-codes the "Open Tab" title, so naming the lane there needs an optional prop
- **Button:** `src/components/board/BoardLanes.vue`, before `.auto-run-button`, with `@dblclick.stop` like its neighbours. Reuse `.open-tab-glyph`. The heading CSS already truncates the name and stops the buttons shrinking (`src/styles/board.css`)
- **Modal:** optional lane id on `src/components/board/OpenTabModal.vue`
- **Focus:** `src/views/BoardView.vue` watches `openTabModalOpen` and always focuses the header button on close. It needs to know which lane, if any, opened the modal
- **Lane orchestrator filter:** `laneTabSessions` in `src/shared/openSessions.ts` drops repeated titles, so filtering its result would lose the tab for the second of two same-name lanes. Pick the lane before that step
- **Headless check:** filter inside `aliveHeadlessLaneRuns` (`src/stores/openSessions.ts`) before checking, not afterwards. Its failure flag covers every lane it checks
- **Ticket filter:** resolve the lane the way `ticketSessions` picks `laneName`: an id not in `lanesFurthestFirst` counts as Unassigned. Compare ids, not names, because lanes can share a name
- No database or IPC changes

## Tests and docs to update
- `openSessions` shared and store tests: lane filter, same-name lanes, unknown lane id, another lane's failed headless check
- `BoardLanes`: button on every lane, label, hidden when tabs can't be focused, double-click
- `OpenTabModal` and `BoardView`: lane named, focus returns to the right button
- Check in the running app on an isolated database copy, with #367 in the test window's name; close it afterwards
- `feature-map.md`: lane heading and Open Tab modal entries

## Decisions
- "Associated with that swimlane" means the ticket's current lane, matching the lane shown on each row. A finished agent's tab therefore follows its ticket to the next lane
- The Lead belongs to the project, so every lane's modal shows the same one

## Design
Mock: `Design/t367-lane-open-tab.html`, on the app's real CSS, showing 9 states. Its "NEW CSS" block goes in `src/styles/board.css` and `src/styles/modal.css`, as marked there. Attached to the ticket as "Design 1". Stitch timed out with no screen.

- **Button:** `>_` in the same filled accent style as Auto Run and ⚙, directly left of Auto Run. Tooltip and label as suggested above
- **Heading size:** all three heading buttons go from 40px to 28px square (the title bar's button height), radius 6, with 4px gaps and 8px after the lane name. With 40px buttons, a 200px lane overflows when the badge shows, and "In Development" is cut off at the default 260px. At 28px no lane name gets less room than it has today
	- Heading rows become 12px shorter on every lane. The buttons stay 28px where the new one is hidden
- **Lane name in the modal:** in the title, "Open Tab: In Development". Unassigned reads "Open Tab: No status". A long name is cut with "…", full title on hover. The header's modal keeps "Open Tab"
- **Lane orchestrator:** singular heading, no count, like the Lead's section. The row keeps the lane name, as in the header's modal
- **Ticket rows:** no lane name on the right, since the title says it; the ticket title gets the space. The count stays
- **Everything else:** same shell, rows, pills, messages and Run button as the header's modal
- **Focus:** the lane buttons get the 2px accent outline when focused by keyboard, including when focus returns on close
- **Motion:** none added

Checked as a static mock in headless Chrome: Solarized Light and Dark, lanes at 260px and 200px, counts up to 128 with a badge of 14. Not checked: the running app, high-contrast themes and hover.

## Out of scope
- Starting lane orchestrators or ticket agents from the modal
- Closing or stopping sessions
- A session count or running indicator on the lane button
- Live refresh while the modal is open
- Changes to the dashboard's Open Tab (#366)

## Open questions
None
