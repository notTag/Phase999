# PRD — #403 Limit how many agents start at once

Branch `t403-limit-how-many` · worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t403`

This PRD is the spec. Where it differs from the Idea text on the ticket, the PRD wins.

## Design
Needed. It adds a "Waiting to start" state with a button to cards and tickets, and changes the Auto Run notices.

## What we're building
A queue for agent starts. At most 3 ticket agents start at the same time on this Mac. The others wait their turn and show "Waiting to start".

## Who it's for
Anyone who runs Auto Run on a full lane, or leaves many tickets on Full auto.

## Problem it solves
Every agent in a launch starts at the same moment. On 2026-12-29 five starts at once put an 8-core Mac at a load of about 280, and all five were recorded as failed. Retrying them together can do the same again.

## What the code does today
Read from the code on this branch:
- `autoRunLane` (`src/stores/agentRuns.ts`) saves every ticket as `running`, then makes one `lane:auto-run` call for the whole lane. One failure fails every ticket in it
- `lane:auto-run` (`electron/ipcHandlers.ts`) fetches origin once, makes the worktrees one after the other, then opens all tabs
- The lane counts as launching (`store.autoRunning`) for that whole call. Handoffs that arrive meanwhile wait in `deferredHandoffs`
- The desktop app can have several windows (New Window). They share one main process
- The browser build is a separate process (`electron/web/server.ts`) with its own handlers. Its tabs share that process
- `agent:sessions-alive` finds a session by its id in the process list. The process shows up before the agent has finished loading
- iTerm2 and Terminal open a new window for every launch call. Ghostty adds to the window it opened before. Warp adds to its focused window for handoffs
- An orchestrator's prompt lists each ticket with its tab title, which contains the session id, so both must be fixed before the orchestrator opens

## How it should work

### 1. One queue, in the main process
- All windows, lanes and boards of the running app share one queue and one limit
- The limit is 3, read from one place each time a slot is given out. #435 will make it changeable while tickets wait
- First in, first out. A batch joins in the order the lane shows
- A ticket can be in the queue or starting only once per lane. A second request for it, from any window, is ignored
- Entries belong to the window that added them. If it closes or reloads, its waiting tickets leave the queue, and slots it took but hasn't launched with are freed
- Don't keep one open request per waiting ticket: a browser allows about 6 connections to a server, so the browser build would stall. Tell the window when a ticket's turn comes, the way agent retries are sent today

### 2. What waits
| Start | Waits |
|---|---|
| Auto Run on a lane, in a terminal | Yes |
| Full auto handoffs, #389's automatic retries, Retry and Start | Yes |
| Lane scripts that run tickets | Yes |
| Orchestrators and the Lead orchestrator, agent or script | No |
| ▶ Run and Resume on one ticket | No, and they take no slot |
| Agents on other machines | No |
| Headless runs | No, until #436 |

▶ Run or Resume on a waiting ticket takes it out of the queue first, so it gets one agent.

### 3. Order of a launch
1. Fetch origin once for the batch, when the lane uses worktrees. If it fails, the whole batch and its orchestrator fail together, as today, so #389 still retries them together
2. Open the orchestrator, if the lane needs one and none is open
3. Put the local tickets in the queue. The lane stops counting as launching here, so later handoffs can join the queue too
4. On each ticket's turn: check it, save it as `running`, make its worktree, open its tab

- Step 4 doesn't fetch again. Worktrees in the same repository are still made one at a time, across lanes too
- Tickets on other machines launch together at step 3, as today
- Session id, tab title and branch are fixed when the ticket joins the queue. The agent, model and terminal are the ones chosen then. The prompt is built from the ticket's text at its turn
- After step 3, a failure affects only its own ticket. Several failures from one batch must all stay readable: a later one doesn't replace an earlier one

### 4. The check before a start
Refresh from the database, then start the ticket only if:
- it is still open, on the board and in the same lane
- it has no run newer than the one it had when it joined the queue
- it isn't waiting for another ticket (#392)
- for a handoff, retry, Retry or Start: Full auto is still on

A ticket that fails the check leaves the queue without an error. When the app sees a waiting ticket move or close, it leaves at once. Coming back to the lane doesn't put it back.

If the refresh fails, keep the ticket first in line and try again after 10 seconds, without holding a slot.

### 5. When a slot is free again
- The session's process was found on two checks in a row, 5 seconds apart, or
- the launch failed, or
- 60 seconds passed since the tab opened

The main process does these checks, so a closed window can't leave a slot taken. A ticket script counts as up when its tab's process is found, or when it has already finished. Agents whose session can't be checked hold their slot for the full 60 seconds.

### 6. On the board
- A waiting ticket shows "Waiting to start", on the card and in the ticket, with a button that takes it out of the queue
- It isn't saved as running or failed, and shows neither "Launch failed" nor "No agent started"
- Taking it out starts nothing and changes nothing else. A Full auto ticket then shows "No agent started" with Start, or its earlier "Launch failed" with Retry, under #389's rules
- Auto Run on a lane skips tickets that are already waiting and says so
- Waiting tickets count as running items (`boardRunningItems`), so the actions a launching lane blocks today stay blocked
- The Auto Run and Full auto notices say how many started and how many wait. Later starts from the same batch show no notice of their own
- Only the window that queued a ticket shows it as waiting (#381)

### 7. What the orchestrator knows
Add a section from the app to every terminal lane orchestrator's prompt, next to the ticket scripts one. Prompts the user has edited get it too. It says:
- The app starts agents a few at a time, so a ticket listed at launch may start later
- Until it starts, the ticket query shows no run, or a run with another tab title than the one listed (in Warp, another session id). Report it as "waiting to start". Its missing tab is not a dead agent and doesn't need the user
- If a listed ticket is still waiting 15 minutes after the last listed ticket started, tell the user: it may have been taken out of the queue

Tickets handed over later appear in the orchestrator's query once they start, as today.

### 8. Terminal windows
- The orchestrator opens as today. Tickets from the queue open the way Full auto handoffs do
- In iTerm2 and Terminal, each ticket then opens in its own window. The windows hint in the Auto Run dialog has to say so

### 9. Launches without a tab (for #436)
Yes, the queue can start an agent that has no tab. It knows nothing about tabs. An entry is a ticket, its lane and its session id, and the queue does three things:
- **Gives a turn:** it tells the window that queued the ticket, and that window runs its own launch. #403 opens a tab. #436 will call `ticket:run-agent`
- **Starts the clock:** the window reports that it launched the agent, and the 60 seconds count from there. In #403 that is when the tab has opened. In #436 it is when the run is sent, because `ticket:run-agent` answers only when the whole run ends
- **Frees the slot:** by the rules in section 5. The process check works without a tab, because a headless agent's command carries the same session id. The window can also free the slot itself. #403 does that when a launch fails, #436 will also do it when a run ends early

#403 needs all of this for its own launches, so it adds no work here. #403 queues no headless run and tests none.

## Acceptance criteria
- [ ] With the limit at 3, Auto Run on 8 tickets starts 3. Each other one starts when a slot frees up, and all 8 end up running
- [ ] Two lanes, two boards or two desktop windows launching together share the limit
- [ ] Full auto handoffs, #389's retries, Retry, Start and ticket scripts follow the limit
- [ ] A failed launch, or an agent that never comes up, frees its slot
- [ ] A batch of 8 runs one `git fetch`. If it fails, all 8 fail together and #389 retries them in one launch with one orchestrator
- [ ] A worktree that can't be made fails only its own ticket
- [ ] A waiting ticket shows "Waiting to start", and never as running, failed or "No agent started"
- [ ] A waiting ticket that moves, closes, loses Full auto (handoffs and retries) or is taken out of the queue never starts
- [ ] A ticket never gets two agents: not by being queued twice, by ▶ Run or Resume while it waits, or from a second window of the same app
- [ ] A handoff into a lane whose earlier tickets still wait joins the queue, and the lane keeps one orchestrator
- [ ] The orchestrator opens at once and reports a waiting ticket as "waiting to start", not as a dead agent
- [ ] ▶ Run and Resume on one ticket don't wait
- [ ] Closing or reloading a window drops its waiting tickets and leaves no slot taken
- [ ] The browser build can queue 8 tickets and still load and save
- [ ] The notice says how many started and how many wait, and two failures from one batch are both readable
- [ ] Unit tests cover the slot count, a limit raised while tickets wait, the order, freeing on up, failed, timed out and window closed, and the check before a start
- [ ] Checked in the running app with 8 tickets, with the Mac's load written down in the PR
- [ ] Typecheck and tests pass

## Decisions
- **Two checks 5 seconds apart, not one:** the process appears before the agent has loaded, so freeing the slot on first sight could let all 8 start within seconds. The 5 seconds are a guess, not measured. Adjust them if the 8-ticket check still shows a load spike
- **Desktop app and browser build each have their own limit.** They are separate processes, so running both can start 6 at once. Sharing one limit would need the database, and using both at once is rare
- **Scripts wait too:** they make the same worktrees and tabs, and leaving them out would need a second launch path
- **One window per ticket in iTerm2 and Terminal:** Full auto handoffs already do this. Adding tabs to an earlier window would be its own ticket
- **The queue is in memory.** After a quit, Full auto tickets that waited show "No agent started" with Start. Other tickets show nothing and need Auto Run again

## Dependencies
- #389, #383 and #392 are merged and on this branch
- #435 (setting) and #436 (headless) wait for this ticket. #435 needs the queue to look again when the limit goes up. #436 joins the queue without a tab, see section 9

## Out of scope
- The Settings control and saving the limit (#435)
- Headless Auto Run (#436)
- A limit on how many agents run at the same time
- Changing the limit by itself based on CPU load
- Keeping the queue across a restart
- One limit across the desktop app and the browser build
- Showing a waiting ticket in windows that didn't queue it (#381)

## Open questions
None.

## Design 1
Mock: `Design/t403-waiting-to-start.html`, on the app's real CSS. Its "New CSS" block is all the styling to add: `.launch-problem-waiting` in `src/styles/board.css`, and a height limit with scrolling for `.message-text` in `src/styles/toasts.css`. Attached to the ticket as "Design 1". Stitch timed out with no screen.

- **Card:** a third state of #389's block (`LaunchProblemBlock.vue`), in the same place under the title
	- "⋯ Waiting to start" and a "Don't start" button. The symbol is in the text colour: waiting is not a problem, so no red or amber
	- At 260px and 200px the button sits under the label
	- While a ticket waits, hide the status symbol an earlier run left in front of its title. #392's and Full auto's labels stay
- **Ticket:** the same block, boxed, between the title and Details. It adds "The app starts a few agents at a time. This one starts by itself when its turn comes."
	- No limit and no place in line: both can change while it waits
	- If the ticket's last run is a failed launch, "Last agent run" stays hidden while it waits
	- ▶ Run stays on. Tooltip: "Starts now, without waiting its turn". The ticket leaves the queue when the Run dialog is confirmed, not when it opens
	- The graph view's ticket panel gets the block too. Graph nodes don't change
- **"Don't start":** no confirmation, since Start, Run or Auto Run puts the ticket back
	- Accessible name "Don't start #393". Tooltip "Take this ticket out of the start queue"
	- Clicking it must not open, select or drag the ticket. When the button goes away with focus on it, focus moves to the card, or to Done in the ticket, as in #389
	- If the ticket's turn came first, it starts, and a notice says "#393 is already starting."
- **Notices**, shown once, when the batch joins the queue:
	- "Auto Run is starting 3 of 8 agents plus an orchestrator tab in Ghostty, one worktree each. 5 are waiting to start." With no free slot it says "0 of 8"
	- None wait: "Auto Run is starting 3 agents plus an orchestrator tab in Ghostty, one worktree each." It says "is starting" because the tabs aren't open yet
	- "Full auto: #380, #383, #397 → Design. 1 is waiting to start." None wait: today's text
	- "Skipped #393, #394: already waiting to start in In Development". The number on the lane's Auto Run button leaves these tickets out
	- Lane scripts: "scripts" instead of "agents". The other endings (orchestrator, machines, Lead) stay as today
- **Failures after joining the queue:** one error banner, one line per ticket, kept until dismissed
	- "Couldn't start 2 agents in In Development." then "#391: <reason>" and "#394: <reason>". A new failure adds its line and updates the count. Another lane's failures go below, under their own first line
	- Full auto keeps #389's first line, with the same lines per ticket. When a retry is coming it is a notice, as today, with "#380: next try at 3:42 PM. <reason>" per ticket
	- After a dismissal, the next failure starts a new banner
	- Past half the window's height the text scrolls and × stays in view
- **Auto Run dialog:** "Open ticket agents in a separate window from the orchestrator" can't be kept where tickets open later, so it is fixed there, with the reason under it. Don't save the fixed value
	- iTerm2 and Terminal: checked and off. "iTerm2 can't add tabs to a window that's already open, so each ticket agent opens in its own window."
	- Warp: unchecked and off. "Warp adds each ticket agent's tab to whichever of its windows is focused."
	- Ghostty: no change
	- In a lane without an orchestrator the checkbox isn't there. Show the hint alone
	- ▶ Run on one ticket doesn't queue, so its dialog stays as today. So does the Lead's checkbox
	- Lane scripts: "ticket script" instead of "ticket agent"
- **Blocked board actions:** list waiting tickets as "#393 (waiting to start)"
- **Motion:** none added

Checked as a static mock in headless Chrome: Solarized Light, Solarized Dark, Dark High Contrast, lanes at 260px and 200px. Not checked: the running app, hover, a scrolling banner and the graph panel.
