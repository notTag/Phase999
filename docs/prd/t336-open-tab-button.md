# PRD — #336 "Open Tab" button in the board header

Branch `t336-add-a-open` · worktree `.worktrees/t336`

## Verdicts
- PRD required: yes. New modal, new Lead-only launch path, liveness across several terminals
- Next lane: Design. New button and modal (Next Lane rule 1)

## What we're building
An "Open Tab" button in the board header. It opens a modal listing this project's active agent sessions in three lists: Lead orchestrator, lane orchestrators, ticket tabs. A click on a row brings that session's tab to the front. If no Lead is running, its row offers "Run".

## Who it's for
The board owner running many agents at once in terminal tabs.

## Problem it solves
- No single place shows which sessions are live for a project
- Reaching a ticket's tab means opening its modal first; reaching an orchestrator's means hunting through terminal windows
- The Lead can only be started as a side effect of an Auto Run

## How it should work

### Button and modal
- In `BoardTitlebar.vue`; it moves into the overflow menu with its neighbours when the header is narrow
- Desktop app only: hidden when `phase999Api.canFocusTerminalTab()` is false, like Go to tab
- The modal opens at once with a "Checking…" state per list, then fills in. One check per open, no refresh while open
- An empty list shows "None active"
- Row click: focused → modal closes. Not focused → modal stays, with Go to tab's existing messages shown on that row
- Rows are real buttons, reachable by keyboard; Esc and backdrop click close the modal

### List 1: Lead orchestrator (always one row)
- Tab open → click focuses it
- Headless → labelled "headless", with its machine if remote, no focus action
- Not running → "Run"
- Check failed (e.g. remote machine unreachable) → "Couldn't check", no Run, so a second Lead is never started by accident

### Run
- Agent and model: Settings → Lead Orchestrator; when unset, the board's Auto-Run orchestrator agent and model
- Terminal (or headless) and machine: the board's Auto-Run defaults, because the Lead settings hold neither. No lane's overrides apply
- Disabled while launching; the running check is repeated just before launch
- Defaults are headless but the agent can't be messaged → Run disabled, with the reason as text
- Success → the row changes to the running state and the notice says the Lead started. Failure → the error shows on the row, and Run is available again

### List 2: Lane orchestrators
- Every lane of the project whose orchestrator tab is open or whose headless run is alive, including lanes of other workflows
- Reverse board order (highest lane position first)
- Two lanes with the same name share a tab title and can't be told apart: show one row per open title
- Machine label: headless runs use the run's `host`; tabs use the lane's `orchestratorHost`

### List 3: Ticket tabs
- Tickets whose last run's tab is open, even if that run has finished, or whose headless run is still running
- A ticket stores only its latest run, so tabs left over from earlier lanes are not listed
- Each row: number, title, current lane, plus "headless" and machine label where they apply
- Newest lane move first; ties by ticket number, highest first
- Remote runs in a terminal have a local ssh tab with the same title, so they can be focused

### "Last moved": use the existing lane visits, no new column
The ticket asked for a `lane_entered_at` field. `ticket_lane_visits` already records this: a trigger on `tickets.lane_id` writes `entered_at` on every move, including UI drags, auto-moves, GitHub sync, releases and agents' direct SQL. Tickets carry it as `laneVisits`.
- Sort key: `enteredAt` of the open visit (no `leftAt`); fall back to `updatedAt`, then `createdAt`, if there is none
- Tickets that haven't moved since that table was added hold the migration date (`backfilled`). They sort below everything moved since, which is correct
- This replaces the `lane_entered_at` and `updated_at` items in the original request. No schema change

## Implementation pointers
- Liveness: ask each terminal once with all candidate titles, not once per title; every call runs `osascript`. `tabLivenessFor` (`src/stores/agentRuns.ts`) already groups tickets this way, with the title fallback for old runs
- Only `'alive'` counts as open. Ghostty and iTerm return `'unknown'`, not `'gone'`, for a missing title (`missingTitleMeansGone`)
- Orchestrators don't record their terminal: check their titles in every `TERMINAL_TARGETS` entry and keep the terminal that answered, since `focusTerminalTab` needs it. `isLeadOrchestratorRunning` returns only a boolean, so split the terminal lookup out of `leadTabOpenInAnyTerminal` and share it
- Headless orchestrators: `store.headlessOrchestratorRun(path, laneId)` with `isOrchestratorAlive`; the Lead's key is `LEAD_ORCHESTRATOR_RUN_KEY`
- `canGoToAgentTab` (`src/shared/agents.ts`) rejects runs with a `host`. Don't reuse it unchanged for this list, and don't change it for the ticket modal
- Focus: move `goToAgentTab`'s focus call and `tabMissNotice` out of `TicketModal.vue` and share them
- Lead launch: reuse `leadLaunchInputs`, `buildLeadOrchestratorLaunch` and `buildHeadlessLeadOrchestratorLaunch` (`src/views/BoardView.vue`). `store.autoRunLane` and `autoRunLaneHeadless` are lane-keyed and their notices count ticket tabs, so add a small Lead-only store action. Hold `claimLeadLaunch` / `releaseLeadLaunch` around it
- `lane:auto-run` (`electron/ipcHandlers.ts`) accepts zero tickets plus a Lead, but throws "Invalid Auto Run orchestrator." when the machine is remote and there is no lane orchestrator. Allow a Lead there too
- Put list building and sorting in a pure function under `src/shared/`, so it can be tested without a terminal

## Tests and docs to update
- Unit: lane order, ticket sort (moved, backfilled, no visits), `'unknown'` excluded, finished run with an open tab included, duplicate lane names, headless rows
- Store: Lead-only launch in a terminal, headless, and when one is already running
- IPC: remote Lead with no lane orchestrator launches; remote with neither still throws
- Component: Run, "Couldn't check", missing tab, empty lists
- `feature-map.md`: header buttons table, Lead orchestrator entry (it says only Auto Run starts one), new modal

## Acceptance criteria
- The header button opens a modal with the three lists, for the current project only
- Lead running in a tab: click focuses it. Headless: labelled, no focus action. Not running: Run starts exactly one Lead with the settings above
- Lane orchestrators: only active ones, furthest lane first; click focuses the tab
- Ticket tabs: only live ones, most recently moved first, with number, title and current lane; click focuses the tab
- A lane move made by direct SQL reorders the ticket list the next time the modal opens
- Focus works in Ghostty, iTerm and Terminal
- Remote rows show the machine label, except a Lead running in a tab, whose machine isn't recorded
- Empty lists show "None active"
- Checked in the running app on an isolated database copy

## Out of scope
- Starting lane orchestrators or ticket agents here
- Closing or killing sessions
- Sessions of other projects
- Live refresh while the modal is open
- Warp: it can't list or focus tabs, so its sessions don't appear

## Design
Mock: `Design/t336-open-tab-button.html`, on the app's real CSS, showing 11 states. Its "NEW CSS" block goes in `src/styles/modal.css`. Attached to the ticket as "Design 1". Stitch timed out with no screen.

- **Header button:** `>_ Open Tab`, secondary, right after "+ Ticket". The terminal prompt glyph (monospace, `aria-hidden`) and the right-hand position keep it apart from "Open In" and "⌁ Open" on the left. It goes in the same overflow `Teleport` as Pull issues, before it. Tooltip: "See and jump to this project's running agent tabs"
- **Modal:** 560px, title "Open Tab", × at the top right (`aria-label="Close"`), no footer. Pinned 48px below the backdrop's top padding instead of centred, so rows don't move under the pointer as the lists fill
- **Scrolling:** the three lists scroll together under a fixed header
- **Focus:** starts on ×, stays put when the lists fill, and returns to the header button on close (to ⋯ when it was opened from the overflow menu)
- **List heading:** eyebrow, with the row count on the right for lane orchestrators and ticket tabs once checked
- **Row you can click:** 40px button with `--color-surface` fill and ↗ at the right. Hover: accent border and hover fill
- **Row you can't click (headless):** the same size, but a plain `div` with no fill and no ↗. Pills read "headless", then the machine
- **Ticket row order:** `#number`, title, pills, current lane, ↗. One line only: the title shrinks first, the lane is capped at 28% of the row. Show the full title and lane with the app's `TitleTooltip`
- **While focusing:** that row is disabled and ↗ becomes "…"; ignore clicks on other rows until it answers
- **Tab not found:** Go to tab's message in red under that row, `role="alert"`. Clicking the row again clears it
- **Lead row text:** "Running", "Not running" or "Couldn't check"
	- Starting: the button reads "Starting…" and is disabled. The row changes to "Running" only once the launch is confirmed
	- Start failed: "Couldn't start the Lead: <reason>" in red under the row, with Run enabled again
	- Run blocked: Run disabled, reason under the row in normal text, tied to the button with `aria-describedby`: "Auto-Run is set to Headless, and <agent> can't be messaged there. Change the agent in Settings → Lead Orchestrator, or the terminal in Settings → Auto-Run."
	- Couldn't check: no button. "<machine> didn't answer, so the Lead may already be running there. Reopen this window to check again."
- **Lane and ticket lists whose check fails:** "Couldn't check. Reopen this window to try again.", never "None active"
- **Motion:** none added

Checked as a static mock in headless Chrome: light and Solarized Dark, a 1280px header and a narrow one. Not checked: the running app, high-contrast themes, hover, and the failed-check text for lists 2 and 3 (not drawn).

## Open questions
None
