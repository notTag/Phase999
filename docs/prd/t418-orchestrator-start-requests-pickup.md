# PRD — #418 Let an orchestrator start a ticket's lane agent

Branch `t418-let-an-orchestrator` · worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t418`

This PRD is the spec. Where it differs from the text above it on the ticket, the PRD wins. Written from the code on `main` at `fb0d952c` and #441's branch at `8feacb4a`.

## Design
Not needed: no control, layout or text in the app changes. A requested start shows the notices a normal Auto Run already shows.

## What we're building
The app picks up a start request that an orchestrator wrote on a ticket, checks it, and starts the lane's agent. If it doesn't start one, it saves the reason on the ticket.

- #441 stores the request and the refusal, and has the claim. This ticket calls them
- #442 tells orchestrators how to ask

## Who it's for
- Lane orchestrators that see a ticket with no agent
- The user, who today has to answer "start its agent from the app?"

## Problem it solves
Only the app window can start an agent, and an orchestrator can't reach it. So each missed start waits for the user, even when nothing needs deciding.

## How it should work

### 1. Picking up a request
New file `src/stores/startRequests.ts`, on the pattern of `ticketWaits.ts`.

- It runs where `releaseFinishedWaits` runs, right after it: in `startFullAutoHandoffs` (so after every refresh and save), and at the end of `load`, after `reconcileAgentRuns`
- Pickups run one at a time, through a promise queue like `releaseQueue`. Don't await `startFullAutoHandoffs` inside it
- For every ticket with a `startRequest`, on every board:
	1. Claim it with `claimStartRequest(ticketId, request.id)`. `null` means another window took it, or it was replaced: do nothing
	2. Use the ticket the claim returned from here on, not the one the window held. Go through `saveQueue`, patch the ticket in place and pass on outside moves, all as `settleTicketWait` does
	3. Run the checks in section 2
	4. Start the agent (section 3) or save the refusal (section 4)
- If the claim itself fails, show the error as `settleWait` does. The request is still there, so the next refresh tries again
- While the user is typing in a field the app doesn't refresh, so the request waits until they stop, like every outside change

### 2. The checks
In this order. The first that fails decides.

| Check | Result |
|---|---|
| The request's `laneId` isn't the ticket's lane | Dropped: no start, no refusal |
| The lane isn't on the board's open workflow (`boardLaneById` finds nothing) | Refused |
| The lane closes tickets | Refused |
| The lane runs a script, or nothing, for its tickets (`laneRunner(lane, 'agent')` isn't `agent`) | Refused |
| The lane has no agent work, counting its agent file (`laneHasAgentWork`) | Refused |
| The ticket is held (`isHeld`) | Refused |
| An agent is starting or waiting to start: `launching` or `waitingToStart` has its `launchKey` | Refused |
| An agent is running here: the run is `running` in this lane, or `agentRunning` has the ticket | Refused |
| The tab of the ticket's last run in this lane is still open | Refused |

- **The lane's runner needs its own check.** `laneHasAgentWork` can be true for a lane whose tickets run scripts or nothing
- **Stale runs.** A closed tab can leave its run marked `running` for up to a minute. When the run says `running`, call `reconcileAgentRuns` first and read the ticket again. Otherwise the orchestrator is told an agent is running when it is gone
- **Open tab.** `terminalHoldingFailedTab` looks only at failed launches. For a request, check any last run from this lane, whatever its status: an agent that stopped with open questions still has its tab. "Unknown" doesn't refuse, as today
- Full auto is not checked, on the ticket or the lane
- The remaining checks (ticket tracker, machine) are already in `launchHandoffGroup`

### 3. Starting the agent
Hand over to `startFullAutoHandoffs`, as the Start button does. Agent, model, terminal, machine and worktree come from the lane, and it goes through the start queue (#403).

- Add an optional `startRequest` to `LaneHandoff`. It marks the handoff as asked for, and its id and lane go into the refusal
- Set `retriesUsed` to all used, and delete a pending automatic retry for the ticket, as `startLaneAgent` does. One request is one try
- `groupByLaunch` keeps requested handoffs apart from the others, because the settings below apply to a whole launch

Full auto is checked in three places after this point. Ticket Points found two; the start queue is the third:

| Place | For a requested start |
|---|---|
| `startDeferredHandoffs` | Keep it when Full auto is off |
| `needsFullAuto` in the queue settings (`autoRunLane`) | `false` |
| `failedRunStartedAtIn`, for retries and the Retry button | Not used: failures go to `noteFailedStart` |

The Start button and queued Full auto launches keep their own checks.

**Notices.** Use Auto Run's existing ones: "Auto Run is starting 1 agent…", not "Full auto: #N → lane", which would be wrong for a ticket with Full auto off. Failures go to `noteFailedStart`, as for Auto Run by hand.

**The orchestrator.** The one that asked is open, so a request must not open a second. Today `autoRunLane` looks for an open one only when everything runs on this Mac (`runsAllLocal`), and opens a new one when it can't tell. For a requested start: look also when the ticket runs on another machine, and open one only when the tab is `gone`.

### 4. When no agent starts
Once a request is claimed it must end in a started agent, a wait in the queue, or a saved refusal. The exceptions are a ticket that was deleted or left the lane.

One helper saves it: it does nothing for a handoff without a `startRequest`, and otherwise calls `saveStartRefusal` with the request's id and lane plus the reason, and patches the ticket in the window. If saving fails, show the error.

After the checks in section 2, these places drop a handoff today, with a notice or silently. Each needs the helper:

| Where | When |
|---|---|
| `withoutHeldTickets` | The ticket became held |
| `launchHandoffGroup` | No agent work, already running, already waiting, ticket tracker problem, machine can't be used |
| `autoRunLane` | The launch failed for the lane, or the queue ignored the ticket because another window had it waiting |
| `startDeferredHandoffs` | The lane is no longer on the open workflow. Refuse instead of `parkHandoffs`, which would forget it was a request |
| `startableTicket` at its turn | It has a newer run, an agent is running, or it is held |
| `launchAtTurn` | The worktree or the terminal failed |
| `leaveStartQueue` | The user took it out of the queue |

**Reasons.** Plain sentences for an agent to pass on. `heldTicketsText` and errors that already have text keep it. #442 matches on the first two, so export them as constants or functions:

| Case | Text |
|---|---|
| Running | `An agent is already running for #N in <lane>.` |
| Starting or waiting | `An agent for #N is already starting or waiting to start in <lane>.` |
| Tab open | `The last agent's tab for #N is still open in <terminal>.` |
| Script | `<lane> runs a script for its tickets, not an agent.` |
| Nothing, or no agent work | `<lane> has no agent work.` |
| Closes tickets | `<lane> closes tickets, so no agent runs there.` |
| Other workflow | `The ticket's lane isn't in the board's open workflow.` |
| Taken out | `The user took #N out of the start queue.` |

**Clearing.** The claim clears an old refusal. Also clear it when a run is saved as `running`, whoever started it, so a ticket with an agent doesn't keep an old refusal.

### 5. What stays the same
- A request never starts a release: nothing here calls `runRelease`. In the Release lane it can start a ticket's agent
- No limit on repeated requests. Each one is a single try with a saved result, and #442 tells orchestrators not to repeat a refused one
- App closed: the request stays on the ticket, and is checked when the app opens

### Known limits
- If the app closes after the claim and before the agent starts, the request is gone and no reason is saved. Tickets in the start queue are lost the same way today. The orchestrator can ask again
- While a claimed ticket waits in the queue it has no request, no refusal and no run in this lane. #442 should read that as "accepted, waiting to start"

## Acceptance criteria
- [ ] A request for a ticket in its lane with no agent starts the lane's agent without the user, once
- [ ] It works with Full auto on or off, on the ticket and on the lane, also when the lane is busy launching and when the ticket has to wait in the start queue
- [ ] It works on both ticket stores
- [ ] The agent uses the lane's agent, model, terminal, machine and worktree settings
- [ ] It reports to the orchestrator already open, and no second orchestrator opens, also when the ticket runs on another machine
- [ ] Nothing starts and the reason is saved for each refused row in section 2, for a machine that can't be used, and for a ticket tracker problem
- [ ] A launch that fails, or a queued ticket that is dropped at its turn or taken out, saves the reason too
- [ ] A request naming another lane than the ticket's current one starts nothing, saves no refusal and is cleared
- [ ] A move the window hadn't seen yet counts: the check uses the ticket the claim returned
- [ ] A run still marked running whose agent is gone doesn't block a request, once it would be marked interrupted
- [ ] Two app windows open: one agent starts, and no refusal is saved by the other
- [ ] A request written while the app is closed is handled when it opens
- [ ] A refusal is cleared when an agent starts
- [ ] A request never starts a release
- [ ] The Start button still refuses a ticket with Full auto off, and queued Full auto launches still stop when it is turned off
- [ ] Typecheck and tests pass

## Tests
- `src/stores/startRequests.test.ts`, on the pattern of `ticketWaits.test.ts`: a start, every refusal, the dropped request, a lost claim, Full auto off on the direct, deferred and queued paths, and each drop point in section 4
- `launchRetries.test.ts` and `startQueue.test.ts`: the existing Full auto checks still hold for handoffs without a request
- In the running app, on a test database (`bun run test-app --ticket 418`): write a request with #441's `sqlite3` statement with two windows open, then one that is refused. Name test windows and tabs with #418, and close them after

## Docs
`feature-map.md`: requested starts.

## Out of scope
- Storing the request (#441) and the orchestrator prompt (#442)
- Showing the request or the refusal in the app
- Starting a release (#345), the start limit (#403), automatic retries (#389)
- The Lead orchestrator asking for starts, and orchestrators on another machine or headless

## Dependencies
- #441 has to merge first. Then merge `main` into this branch: `main` is in it up to `fb0d952c`
- #442 waits for this ticket and uses the reason texts above

## Estimate
3 points still stands. The start queue's own checks and the drop points are more than Ticket Points listed, so it is at the top of that range.

## Open questions
None.

## Decisions

In Development lane, 2026-12-30:

- The reason texts in section 4 are unchanged. One was added, for a queued ticket that got a newer run before its turn: `#N got another run while it waited to start in <lane>.`
- Warp and iTerm2 can't always say whether an orchestrator's tab is still open. A requested start then opens no second orchestrator. It opens one only when the old tab is known to be gone. Other Auto Runs work as before
- Checked in the running app, on a copy of the database with two windows open: one agent for one request, a repeat request refused, a request for another lane dropped, and a request written while the app was closed handled on opening. Reusing the orchestrator and other machines are covered by unit tests only

In Merge Request Review lane, 2026-12-30:

- A terminal that isn't running counts as having no tabs, for every tab check. Its tabs are gone, so a request then opens an orchestrator
- Running a waiting ticket by hand saves no refusal: the user's own run takes the request's place
- Checked again in the running app after the last `main` merge, in Ghostty with two instances open on one copied database: one agent per request, one orchestrator opened when its tab was gone and reused by the next requests, a repeat request and a script lane refused, a request for another lane dropped, and a request written while the app was closed handled on opening
- An agent that dies within 3 minutes of its launch still counts as running until those minutes are over, as everywhere else in the app. A request is refused until then
- Warp, iTerm2 and other machines were not checked live. Unit tests cover them
