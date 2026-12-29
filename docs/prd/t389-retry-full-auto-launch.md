# PRD — #389 Retry a failed or missed Full auto launch

Branch `t389-retry-a-failed` · worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t389`

This PRD is the spec. Where it differs from the Idea text on the ticket, the PRD wins.

## Design
Needed. It adds two labels, a failure reason, a next-retry time, and Retry and Start buttons to tickets.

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
