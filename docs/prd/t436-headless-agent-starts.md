# PRD — #436 Headless Auto Run follows the limit on agents starting at once

Branch `t436-headless-auto-run` · worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t436`

This PRD is the spec. Where it differs from the Idea text on the ticket, the PRD wins. It builds on #403's PRD (`docs/prd/t403-limit-agent-starts.md` on branch `t403-limit-how-many`), and "section N" below means a section of that one.

## Design
Needed. Headless tickets get #403's "Waiting to start" state, and the headless Auto Run notice changes.

## What we're building
Headless Auto Run starts its tickets through #403's queue, under the same limit as every other launch. Tickets over the limit wait and show "Waiting to start".

## Who it's for
Anyone who runs headless Auto Run on a lane with more than a few tickets, or next to terminal lanes.

## Problem it solves
#403 limits agent starts in a terminal. Headless Auto Run would still start every agent in one loop, so a large lane could overload the Mac the same way, and push past the limit while terminal agents are starting.

## What the code does today
Read from the code on this branch, before #403:
- `autoRunLaneHeadless` (`src/stores/agentRuns.ts`) makes every worktree in one call per machine, starts the orchestrators, then starts every ticket without waiting
- `runTicketAgent` creates the session id, saves the run as `running`, and sends `ticket:run-agent`. That call answers only when the whole run ends, up to 30 minutes per attempt
- `runTicketAgent` runs a ticket in whatever lane it is in by then, with the prompt built for the launch lane
- It also clears the error on screen and shows "Agent running on #N…" each time it starts
- Full auto handoffs always open tabs, so Auto Run is the only headless launch of a whole lane

## How it should work

### 1. Order of a launch
1. Fetch origin once for the batch, when the lane uses worktrees. If it fails, nothing starts and the error shows, as today
2. Start the orchestrators. They don't wait
3. Put the tickets on this Mac in #403's queue, in the order the lane shows. Tickets on other machines start now, as today
4. `autoRunLaneHeadless` returns, and the lane stops counting as launching

### 2. On a ticket's turn
1. #403's check before a start (section 4) runs
2. The run is saved as `running`, with the session id fixed when the ticket joined the queue
3. Its worktree is made, without fetching again
4. `ticket:run-agent` is sent, and the window tells the queue the agent was launched. Don't wait for the answer: it comes when the run ends

- The agent and model are the ones chosen in the dialog. The prompt is built from the ticket's text at its turn. If the orchestrator failed to start, the prompt says so, as today
- If the worktree or the launch fails, only that ticket fails. It is saved as a failed run with the reason and no session id

### 3. When the slot is free again
Whichever comes first:
- the session's process was found on two checks in a row, 5 seconds apart (section 5)
- the run ended: finished, failed, blocked or killed
- the worktree or the launch failed
- 60 seconds passed since `ticket:run-agent` was sent. This covers agents without a session id to check

The window frees the slot when a run ends or a launch fails. The queue does the rest. Freeing a slot that is already free does nothing, so a run that is found and later ends doesn't raise the limit.

A run's own retry after a dropped connection takes no new slot.

### 4. Ticket scripts
Ticket scripts of a headless lane wait too, as they do in a terminal. They have no tab or session id, so one counts as up when the app reports its run id as running on two checks in a row, 5 seconds apart, or when it has already finished (`headlessScriptOutcome`). The 60 seconds apply as well.

### 5. On the board
- Waiting tickets look and behave as in #403: "Waiting to start" on the card and in the ticket, with a button that takes them out of the queue
- The notice says how many started and how many wait. Exact words are for Design. It keeps today's notes about the orchestrator, other machines, worktrees and skipped tickets
- Auto Run skips tickets that already wait, and says so
- A ticket that starts from the queue shows no "Agent running on #N…" notice and doesn't clear an error on screen
- The notices when a run ends stay as they are

### 6. What a headless orchestrator knows
#403 adds its section only to terminal orchestrators. Headless ones get their own version, including when the user edited the prompt:
- The app starts agents a few at a time, so a ticket listed at launch may start later
- Until it starts, the run status query shows no run, or a run that started before this orchestrator did, and its session can't be messaged. Report it as "waiting to start". It is not a dead agent
- If a listed ticket still waits 15 minutes after the last listed ticket started, tell the user: it may have been taken out of the queue

A headless session name has no session id in it, so the start time is what tells an old run from a new one. The query has to return it.

## Acceptance criteria
- [ ] With the limit at 3, headless Auto Run on 8 tickets starts 3. Each other one starts when a slot frees up, and all 8 run
- [ ] A headless lane and a terminal lane launching together share the limit
- [ ] A slot is free again when the process is found twice, the worktree or launch fails, the run ends, or 60 seconds pass
- [ ] A slot is freed once per run
- [ ] A long run doesn't hold its slot until it ends
- [ ] A batch of 8 runs one `git fetch`. A worktree that can't be made fails only its own ticket
- [ ] A waiting ticket is never saved as running before its turn
- [ ] A waiting ticket that moves, closes or is taken out of the queue never starts
- [ ] Orchestrators start first and don't wait. ▶ Run on one ticket doesn't wait
- [ ] Agents on other machines start at once and take no slot
- [ ] Headless ticket scripts follow the limit
- [ ] The notice says how many started and how many wait, and a later start doesn't clear an error on screen
- [ ] The headless orchestrator reports a waiting ticket as "waiting to start", also when it has an older run in the same lane
- [ ] Unit tests cover the shared limit, each way a slot is freed, and freeing it only once
- [ ] Checked in the running desktop app with 8 headless tickets, with the Mac's load written down in the PR
- [ ] Typecheck and tests pass

## Decisions
- **No queue work here.** #403's queue takes entries without a tab (section 9). If the merged queue can't, stop and point this ticket again
- **#403's two checks 5 seconds apart, no longer hold for headless.** The queue then has one rule for "up". Headless starts lack the delay of opening a tab, so the 8-ticket check decides whether 5 seconds is enough. If the load spikes, raise it for every launch
- **Slots are freed on a run's end from the window**, because only the window that sent the run gets its result

## Known limit
In the browser build, every running headless agent keeps one request open until it ends, and a browser allows about 6 per server. More than about 5 running at once can stall the page, and a ticket whose turn comes then may be late to launch. This is so today, and the queue neither causes nor fixes it. Read from the code, not tested. The fix, answering `ticket:run-agent` at once and sending the result later, is its own ticket.

## Dependencies
- #403 has to merge first. Bring this branch up to date with `main` and check the names above against the merged code
- #435 changes the limit. Nothing here depends on it

## Out of scope
- The queue and its look on the board (#403)
- The Settings control (#435)
- A limit on how many agents run at the same time
- The browser build's open requests (see Known limit)

## Estimate
2 points and about 150,000 tokens still stand. The queue needs no change. The orchestrator section and the script check are small additions.

## Open questions
None.

## Design 1
Mock: `Design/t436-headless-waiting-to-start.html`, on the app's real CSS. Attached to the ticket as "Design 1". Written against #403's merged code. Stitch timed out with no screen.

No new components, CSS, colors or motion. Only the notice text is new.

- **Card and ticket:** #403's "Waiting to start" block and "Don't start" button, unchanged. A headless ticket and a terminal ticket look the same while they wait
	- When its turn comes, the block goes and the green running dot shows. No notice
- **Notices**, shown once, when the batch joins the queue. They keep the word "runs", as headless notices do today:
	- Some wait: "Auto Run is starting 3 of 8 headless runs plus a headless orchestrator, one worktree each. 5 are waiting to start."
	- No free slot: "Auto Run is starting 0 of 4 headless runs…"
	- None wait: "Auto Run is starting 3 headless runs plus a headless orchestrator, one worktree each."
	- Every ticket on another machine: today's text, "Auto Run started 3 headless runs…"
	- Some on another machine: those count as starting, since they don't wait
	- Lane scripts: "headless scripts" instead of "headless runs"
	- The notes about the orchestrator, machines, worktrees and Lead stay as today. So does the notice for starting only an orchestrator
	- Reuse `startingWords`, `waitingSentence` and `alreadyWaitingNotice`
- **Skipped tickets:** "Skipped #393, #394: already waiting to start in In Development", as in #403. When a second "Skipped" sentence follows, put a full stop between them. Today they run together
- **A ticket that never started** (its worktree or launch failed): #403's banner through `noteFailedStart`. "Couldn't start 2 agents in In Development." then one "#391: <reason>" line per ticket
	- One message per failure: leave out today's "Agent run on #391 failed" for these
	- The card shows the red ✕ and the ticket's last run has the reason, as headless failures do today. No "Launch failed" block or Retry: Retry uses the lane's saved Auto Run settings, which may open a tab
- **A run that started and then failed:** today's text, "Agent run on #392 failed — see the ticket's last run."
- **`git fetch` fails:** today's error. No ticket shows as waiting
- **Auto Run dialog:** no change. Headless has no window choices to fix
- **▶ Run on a waiting ticket:** as in #403, it starts now and leaves the queue
- **Headless orchestrator prompt**, in place of #403's terminal section:
	- "Waiting to start (from the app; overrides what the prompt above says about a run that is missing):"
	- "The app starts agents a few at a time, so a ticket listed above may start later."
	- "Until it starts, the run status query shows no run for it, or a run that started before <launch time>, and its session can't be messaged. Report it as "waiting to start". It is not a dead agent and doesn't need the user."
	- "If a listed ticket is still waiting 15 minutes after the last listed ticket started, tell the user: it may have been taken out of the queue."
	- The app fills in `<launch time>`, so the orchestrator doesn't have to work out when it started

Checked as a static mock in headless Chrome: Solarized Light, Solarized Dark and Dark High Contrast. Not checked: the running app.
