# PRD — #366 "Open Tab" on the Project Dashboard

Branch `t366-add-open-tab` · worktree `.worktrees/t366`

## Verdicts
- PRD required: yes. New modal content across projects, with shared code to split out of the board's modal
- Next lane: Design. New button and modal layout (Next Lane rule 1)

## What we're building
A ">_ Open Tab" button in the Dashboard title bar. It opens a modal listing the running agent sessions of every project currently shown, grouped by project. Clicking a row brings that terminal tab to the front.

## Who it's for
Someone running agents in several projects at once.

## Problem it solves
The board's Open Tab button (#336) covers one project. Finding an agent when you don't know which project it belongs to means opening each board in turn.

## How it should work

### Button
- Same label, glyph and visibility rule as the board's: hidden when `phase999Api.canFocusTerminalTab()` is false
- Moves into the Dashboard's overflow menu when the title bar is narrow
- Suggested tooltip: "See and jump to running agent tabs in the projects shown"

### Which projects
- The projects left after the status, priority, metric tile and search filters, fixed when the modal opens
- Order and names match the cards: `sortedProjects` and `getProjectDisplayName`. Don't use `displayProjects`, which moves an expanded card out of sort order

### List
- One group per project. Inside it: Lead, lane orchestrators, ticket tabs, in the board modal's order and with its row details
- The Lead's row must say what it is. Its session name is only "Running", because the board's modal has a "Lead orchestrator" heading above it
- Projects with no sessions are left out. There is no "Not running" or "Run" for a Lead
- Headless sessions have the "headless" label and no click action

### States
| State | What shows |
|---|---|
| Just opened | "Checking…" |
| Some projects still waiting on a remote machine | Finished projects are listed and clickable; "Checking…" stays until all are done |
| All checks done, nothing found | "None active" |
| No projects match the filters | "None active" |
| A terminal didn't list its tabs | One failure message for the whole modal, plus every row that was found. Not repeated per project |
| A project's remote machine didn't answer | That project's group shows the failure message, with any rows it has, even if it has none |
| Clicked tab is gone | Modal stays open, existing message in red under that row |

Failure text: the board modal's "Couldn't check. Reopen this window to try again."

### Closing and keyboard
- Same as the board's modal: focus starts on ×; ×, Esc and a backdrop click close it; focus returns to the button, or to ⋯ when the button is in the overflow menu
- While it is open, Esc closes only the modal, not the Settings panel or an expanded card, and arrow keys don't move between project cards

## Implementation pointers
- **One terminal check:** `checkOpenSessions` (`src/stores/openSessions.ts`) starts its own `checkTabsAmong`, so calling it per project would ask each terminal once per project. Let it accept a shared `tabCheck`, as `runningLeadSession` already does, and pass one check over all projects' titles. The IPC handler has no limit on the number of titles
- **Telling failures apart:** a failed terminal marks every project's lists incomplete and rejects every Lead check. When the shared check's `hasFailedCheck` is true, show the modal-wide message and drop projects with no rows. Otherwise, a rejected or incomplete list belongs to that project
- **Row keys repeat between projects:** keys are built from lane ids (`tab:prd`) or the fixed Lead key, and projects share lane ids (119 lanes, 29 distinct ids in the live database). Combine the key with the project path for `v-for`, the busy state and the error state, or a message appears under the wrong row
- **Shared code:** move the row markup and click-to-focus handling out of `OpenTabModal.vue` so both modals use them. The Lead launch code stays in the board's modal, which depends on `useBoardContext()`
- **Refresh:** call `store.refresh()` once before checking, as the board's modal does. It covers every project
- **Esc:** `handleDashboardKeydown` in `DashboardView.vue` needs an early branch for this modal, before `moveFocusWithArrow`
- **Focus return:** copy `focusOpenTab` in `BoardTitlebar.vue`; `TitlebarOverflow` already exposes `focus()`
- No database or IPC changes

## Acceptance criteria
- The button appears in the Dashboard title bar, moves into the overflow menu when narrow, and is hidden where terminal tabs can't be focused
- With the Active filter on and 7 projects showing, the modal lists the open tabs of those 7 projects and no others
- Changing any filter or the search and reopening the modal changes the list
- Groups follow the Dashboard's sort order and use the card's name, including when a card is expanded
- Rows within a group match what that project's board modal lists, minus the Lead's "Not running" and "Run"
- Projects with no sessions are left out; if none has any, "None active" shows
- Clicking a row focuses the tab and closes the modal; a missing tab shows the message under that row only
- Headless rows are labelled and can't be clicked
- Opening the modal asks each terminal once, however many projects are shown
- A failed check never shows as "None active" and never hides rows that were found
- One silent remote machine doesn't hold back other projects' rows
- The board's Open Tab modal behaves as before, and its existing tests pass

## Tests and docs to update
- Store: two projects with one call per terminal; two projects sharing a lane id; terminal failure; one project's machine silent
- Component: grouping and order, empty projects left out, "None active", both failure types, missing tab under the right row, headless row
- Dashboard: Esc closes only the modal, focus returns to the button
- Check in the running app on an isolated database copy, with #366 in the test window's name; close it afterwards
- `feature-map.md`: Dashboard title strip table (2.1) and a new entry pointing to 3.1a

## Out of scope
- Starting a Lead from the Dashboard
- Closing or killing sessions
- Tabs Phase999 didn't open, and tabs left over from a ticket's earlier runs
- Warp sessions: Warp can't list its tabs
- Live refresh while the modal is open

## For Design to settle
- How the project heading and the three kinds of session are told apart inside a group
- Where "Checking…" sits, so that late results don't push rows under the pointer
- Where the modal-wide failure message sits
- The button's position in the title bar

## Open questions
None
