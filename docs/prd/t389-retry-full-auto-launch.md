# PRD — #389 Retry a failed or missed Full auto launch

Branch `t389-retry-a-failed` · worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t389`

This PRD is the spec. Where it differs from the Idea text on the ticket, the PRD wins.

## Design
Mock: `Design/t389-launch-problems.html`, on the app's real CSS, showing 8 states. Its "NEW CSS" blocks go in `src/styles/board.css` and `src/styles/ticket-modal.css`, as marked there. Attached to the ticket as "Design 1". Stitch timed out with no screen.

- **Card:** a block under the title, whatever card fields are hidden
	- First line: symbol, label and button. Red ✕ "Launch failed" + Retry, or amber ○ "No agent started" + Start. Only the symbol is coloured, because amber text is hard to read on light themes
	- "Launch failed" adds the reason (3 lines at most, full text on hover) and "Next try at 3:42 PM" when this window has a retry coming. It is a clock time, so nothing counts down
	- The ✕ in front of the title goes away for these runs, so the card shows one ✕. "Agent failed" keeps it
	- At 200px the button wraps under the label
- **Ticket:** the same block, boxed, between the title and Details, so it shows with every section closed. The Ticket fields menu can't hide it
	- Shows the whole reason, scrolling past 8rem, and "Next try at 3:42 PM (retry 2 of 3)"
	- "No agent started" adds "This ticket is in <lane> with Full auto on, but no agent has started."
	- Hide "Last agent run" under Agent completion while "Launch failed" shows, since it repeats the reason
	- The graph view's ticket panel gets it too, as it uses the same modal. Graph nodes don't change
- **No retry coming:** show no line about it. Another window may hold the retry, so "won't try again" could be wrong
- **Buttons:** secondary, 24px high on cards and 28px in the ticket. Accessible names "Retry #380" and "Start #367". Tooltip: "Start this ticket's agent with the lane's Auto Run settings"
	- A click on the card's button must not open, select or drag the ticket
	- The block disappears when the launch starts or queues, and the button with it. If the button had keyboard focus, move focus to the card, or to Done in the ticket
- **Toasts:** the reason goes on a second line, without Electron's "Error invoking remote method" prefix
	- Retry coming (notice): "Full auto couldn't start #380, #383 in Design. Next try at 3:42 PM."
	- No retry left, or a cause that can't pass (error): "Full auto couldn't start #380, #383 in Design. Press Retry on each ticket to try again." One ticket: "Press Retry on the ticket to try again."
	- Tab already open (notice): "Didn't start #372: its agent tab is already open in Ghostty." The label stays
	- A launch that works, or queues, keeps today's notices
- **Lane's unseen count:** no change. Opening the ticket clears it from the count but not the label. "No agent started" isn't counted
- **Timing:** the lane clock ticks once a minute, so "No agent started" appears 2 to 3 minutes after the ticket enters the lane. No new timer
- **Motion:** none added

Checked as a static mock in headless Chrome: Solarized Light and Dark, lanes at 260px and 200px. Not checked: the running app, high-contrast themes, hover and the graph panel.

## What we're building
1. A lane change that reaches the app through a save starts the next agent, as one that arrives in a refresh does
2. A Full auto launch that fails for a passing reason is tried again, up to 3 times
3. A Full auto ticket whose agent didn't start says so, with a button to start it

## Who it's for
Anyone who leaves tickets on Full auto and isn't watching the board.

## Problem it solves
One failed fetch or one missed move stops a ticket for good. The board shows nothing, or "Agent failed" until the ticket is opened, so the user finds out only when an orchestrator or a look at the board tells them.

## What the code does today
Read from the code on this branch:
- `writeBoard` (`src/stores/projects.ts`) works out hand-offs before it sends the writes. `dispatchBoardWrites` → `patchTicketInPlace` then copies in the whole stored ticket, including a lane an agent just changed. Nothing compares lanes after that
- `reloadAfterFailedWrite` has the same gap: it replaces the board with a fresh read and checks no hand-offs
- `autoRunLane` (`src/stores/agentRuns.ts`) is the only code that saves a terminal run as `failed`, and it clears `sessionId`. So `mode: 'terminal'` + `status: 'failed'` + no `sessionId` means "launch failed"
- `lane:auto-run` (`electron/ipcHandlers.ts`) first prepares (reach machines, clone, fetch, worktrees), then opens tabs. The renderer gets one error for both, so it can't tell whether a tab opened. Tabs open one window at a time, and a timed-out script may already have opened some
- A machine blocker (unknown machine, no project path on it) shows an error and saves no run
- A lane can have a prompt file that is empty. Backlog, GitHub Issues, Value Determination and Design Match Review do on this board. `laneMayHaveAgentWork` counts those as agent lanes, `laneHasAgentWork` with the file's text doesn't

## How it should work

### 1. Lost moves
- After a save, compare each ticket's stored lane with the lane this window had or wrote. A difference is an outside move: run the normal Full auto hand-off
- Take the "before" lanes before the writes go out: `patchTicketInPlace` changes ticket objects in place
- Do the same for the fresh read in `reloadAfterFailedWrite`, so a failed save doesn't lose a move
- The user's own moves still start nothing. Each outside move starts one agent

### 2. Automatic retry
Retry only when all of these hold:
- The launch was a Full auto hand-off, or an automatic retry of one
- It failed while preparing, before any tab was asked to open
- The cause can pass:
	- a git or SSH command hit its time limit
	- a network error: host not found, connection refused, reset, closed or timed out, network unreachable, no route to host, HTTP 5xx from the remote
	- the fetch ran out of ref-lock retries
- Anything else is not retried: no access, host key failure, not a git repository, bad branch name, unknown terminal, machine blockers, and any error the app doesn't recognise

The main process decides, where the original error is known. It returns the failure as a result (message + can retry), because Electron passes only an error's message to the renderer. Don't match on message text in the renderer.

Schedule:
- Retries run 1, 5 and 15 minutes after each failure. Then they stop
- Tickets that failed together retry together, in one launch with one orchestrator. Tickets that no longer qualify are left out
- If the lane is launching when a retry is due, it queues like any hand-off
- Kept in memory, in the window whose launch failed. Quitting or reloading drops them; the label and Retry stay

Just before each retry, refresh from the database, then retry a ticket only if:
- it is still open, in the same lane and on Full auto
- its saved run is still the failed run being retried. Any newer run (by hand, or from another window) cancels it

Each retry uses the lane's settings and prompt as they are at that moment, through `startFullAutoHandoffs`.

Error banner: while a retry is coming, show a notice that says when. Show the error banner when no retry is left or the cause can't pass. Error banners stay until dismissed, so one shown early would outlive a retry that worked.

### 3. Labels
Both show only on open Full auto tickets, in lanes that have agent work and don't close tickets.

| | Launch failed | No agent started |
|---|---|---|
| When | The ticket's run is a failed launch (see above) in its current lane | In the lane for over 2 minutes, with no run in this lane that started after the ticket entered it |
| Shows | Reason, next retry time if this window has one, Retry | Start |
| Clears | An agent starts, or the ticket moves | An agent starts, or the ticket moves |

- "Launch failed" replaces "Agent failed" for these runs, and opening the ticket doesn't clear it
- Launches started by hand that fail on a Full auto ticket show it too, with no automatic retry
- With Full auto off, a failed launch shows "Agent failed", as today
- A machine blocker saves a failed run with its message, so it shows "Launch failed" at once
- Hide both labels while the ticket's launch is running or queued
- "Has agent work" uses the prompt file's text, as launches do. Otherwise every Full auto ticket in Backlog would be flagged
- Time in lane comes from the open lane visit. No open visit: no "No agent started" label
- "No agent started" appears by itself once the 2 minutes pass, without a refresh

### 4. Retry and Start
- Both launch that one ticket at once, with the lane's Auto Run settings, through the same path as a hand-off
- Both work on a ticket the user dragged or just created
- A press cancels the ticket's pending automatic retry. If the launch fails again, the label stays and no automatic retry follows
- Off while the ticket's launch is running or queued, so a double click opens one agent
- If the failure came while opening tabs, Retry first looks for the failed run's tab by its saved title. If it is open, don't launch: tell the user it is open. If the terminal can't be checked (Warp), launch

## Acceptance criteria
- [ ] An agent moves a ticket while the app saves another field on it: the next lane's agent starts, once
- [ ] The same move arriving in the reload after a failed save also starts it, once
- [ ] Dragging a ticket still starts no agent
- [ ] A Full auto launch that fails on fetch and then works starts the agent without the user, and leaves no error banner
- [ ] Retries come 1, 5 and 15 minutes after each failure. After the third fails, "Launch failed", the reason and Retry stay, also after opening the ticket and after a restart
- [ ] A cause that can't pass, or isn't recognised, is not retried and shows "Launch failed" at once
- [ ] A failure while opening tabs is never retried automatically
- [ ] No retry if the ticket moved, closed, lost Full auto or got a newer run, including one saved by another window
- [ ] Three tickets that fail together retry in one launch with one orchestrator; if one has moved, the other two still retry
- [ ] A retry never opens a second agent for a ticket, and hands over to the lane's orchestrator if that is open
- [ ] A Full auto ticket moved while the app was closed shows "No agent started" after the app opens
- [ ] A new Full auto ticket in an agent lane shows "No agent started" after 2 minutes
- [ ] A ticket that returns to a lane it ran in before, and gets no new run, shows "No agent started"
- [ ] Neither label shows with Full auto off, in lanes with no agent work (including an empty prompt file), in lanes that close tickets, or while a launch is running or queued
- [ ] Retry and Start use the lane's agent, model, terminal, machine and worktree settings
- [ ] An agent that ran and failed still shows "Agent failed"
- [ ] Unit tests cover the lost move, which causes are retried, the schedule (fake timers), the check before a retry, and both label rules
- [ ] Typecheck and tests pass

## Decisions
- "No agent started" flags the ticket and doesn't start it: the database doesn't record who moved a ticket, so a missed hand-off looks the same as a drag
- Unrecognised errors are not retried. A wrong retry repeats a failure nobody can fix by waiting; Retry is one click
- Two windows: #381 is still in Backlog and has settled nothing. Only the window that failed holds the retries, and the refresh before each one sees runs other windows saved. Two windows launching at the same instant stays with #381
- Orchestrator prompts: no change. Neither the text the app generates nor this board's prompt files tell the user to start agents
- No new database column

## Dependencies
- #383 (in Design, not merged) changes `fetchOrigin` in `electron/ticketWorktree.ts`: one retry on a timeout and a clearer message. This ticket needs the same function to report whether the cause can pass. Either can merge first; the second one merges the two changes
- With #383, a fetch that keeps hanging takes about 2 minutes to fail. The 1, 5 and 15 minutes count from the failure

## Out of scope
- Starting new or dragged tickets automatically
- Retrying a fetch inside one launch (#383)
- Two windows launching the same lane (#381)
- The lane's Full auto toggle wording (#346) and tickets created with Full auto off (#347)
- Restarting interrupted agents
- Keeping retries across a restart
- Retrying headless runs: Full auto hand-offs always open a terminal tab

## Open questions
None.
