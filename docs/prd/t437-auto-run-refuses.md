# PRD: Auto Run says why a busy lane refuses it (#437)

Required: yes. It changes when agents start, and a wrong release could start a lane twice or leave it busy.

This PRD is the spec. Where it differs from the ticket, the PRD wins.

Branch `t437-auto-run-refuses`, worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t437`.

## Design
Needed. It adds a message where there is none today and rewords two others. No new control, layout or style: the text goes in the existing notice banner.

Done: `Design/t437-auto-run-refuses.html`, screenshot "Design 1" on the ticket.
- The message in section 2 is final, word for word. `<lane name>` is the name shown on the board
- Existing cyan notice: no new CSS, icon or button. It goes away after 30 seconds or with ×
- Skipped tickets follow in the same banner, after the message: "… in a moment. Skipped #390: agent already running in In Development"
- An error while Run prepares is the red error banner, which stays until dismissed
- The cards don't change on a refusal: checkmark, "Waiting to start" and "held" label stay

## What we're building
One claim on a lane. Run takes it before it changes anything about a ticket and holds it until its launch is over. A Run that can't take it changes nothing and says why.

## Who it's for
Anyone who presses Run while the same lane is still starting agents, by hand or from Full auto.

## Problem it solves
- The launches refuse a busy lane by returning `false`, with no message
- Run changes the ticket first (start queue, wait, checkmark), then reads prompt files, then launches. Another launch can take the lane in between, and the ticket ends up with no wait, no place in line and no agent

## How it should work

### 1. The claim
A new store action, `withClaimedLane(projectPath, laneId, launch)`, implemented in `src/stores/agentRuns.ts`:
1. Lane busy: set the notice, return `false`, never call `launch`
2. Otherwise mark the lane busy, with nothing awaited between the check and the mark
3. Run `launch` and return its result
4. Whatever happens (result, `false` or error): free the lane, then call `startDeferredHandoffs`. Errors pass through to the caller

This is the only place that refuses a busy lane, and the only place that sets or clears `autoRunning`.

### 2. The message
`<lane name> is still starting other agents, so nothing was started. Run it again in a moment.`

One text for one ticket, a whole lane, the orchestrator only, terminal and headless. Design may reword it. It must keep the lane's name, that nothing started, and what to do.

### 3. Run (`confirmAutoRunLane` in `BoardView.vue`)
1. Close the dialog, save the dialog's picks, check for runnable tickets, scripts and the ticket tracker, as today
2. Claim the lane. Everything below happens under the claim
3. Take the ticket out of the start queue (▶ Run on one ticket only)
4. End its wait
5. Uncheck the tickets
6. Build the prompts and launch

- Stopping at step 3 or 4 returns `false` from the claimed work. Those steps keep their own messages
- An error in steps 3 to 6 that reaches Run is shown with `store.error = errorMessage(error)`
- Read the board's path once at the start and use it for the claim, the queue, the wait and both launches. `projectPath` follows the route, so it changes if the user leaves the board while prompts are read
- The notice about skipped tickets is still added afterwards, also to a refusal

### 4. Full auto and start requests (`launchHandoffGroup`)
- Its own check stays: a busy lane queues the handoff. That isn't a refusal
- It wraps its `autoRunLane` call in `withClaimedLane`. Nothing may be awaited between its check and that call

### 5. What goes away
- The check, the mark and the release in `autoRunLane` and `autoRunLaneHeadless`, including their `startDeferredHandoffs` calls. Their other cleanup stays and still runs before the lane is freed
- The checks in `endWaitForRun` (`ticketWaits.ts`) and `leaveStartQueueToRun` (`BoardView.vue`)

## Cases

| Case | Result |
|---|---|
| ▶ Run on a ticket, lane busy | Message. The ticket keeps its wait, its place in line and its checkmark |
| Run on a whole lane, lane busy | Message, no agent. Checkmarks stay |
| Run for the orchestrator only, lane busy | Message, no orchestrator |
| Lane busy, and some tickets would have been skipped | Message, then the skipped notice |
| Lane gets busy while the dialog is open, or during the script and tracker checks | Refused at the claim, as above |
| Script or tracker check fails | Its own error, as today. The lane was never claimed |
| Second Run while the first reads prompt files | The second is refused. The first launches |
| Full auto handoff while Run reads prompt files | Queued, then started when Run's launch is over |
| Ticket can't leave the queue because it is already starting | "#N is already starting", lane free, queued handoffs start |
| Wait can't be ended, or the ticket changed elsewhere | Today's message, lane free, queued handoffs start |
| Reading prompt files or the queue call fails | The error is shown, lane free, queued handoffs start. A wait already ended and a queue place already left are not restored: this is a failed start, not a refusal |
| The launch fails, such as a terminal error | As today: the run is marked failed, the lane is free |
| A queued handoff starts as the lane is freed | It takes its own claim. Nothing frees the lane after it |
| Two lanes, or the same lane in two projects | Independent, as today |
| Same lane launched from two app windows | Not refused, as today: the busy flag is per window |
| The user leaves the board while Run prepares | Run finishes for the board it was pressed on |
| Resume | Unchanged, it doesn't use the claim |

## Execution plan
1. `agentRuns.ts`: add `withClaimedLane` and the message. Remove the claim and release from both launches. Wrap the call in `launchHandoffGroup`
2. `projects.ts`: add the action
3. `ticketWaits.ts`: remove the check and its unused import
4. `BoardView.vue`: reorder `confirmAutoRunLane` as in section 3, remove the check and its unused import
5. Tests, below
6. `feature-map.md`: update the "▶ Run on a held ticket" line under "When it starts" (#392) and the "▶ Run on a waiting ticket while its lane is still launching" line under "Start queue" (#403), and describe the claim there
7. Run `bun run typecheck` and `bun run test`
8. Check in the app with `bun run test-app --ticket 437 --no-agents` that the message shows, then close the window. If a busy lane can't be produced there without starting agents, say so in the PR and rely on the tests

Steps 1 to 4 go in one commit: a claim on top of the old checks makes Run refuse itself.

### Tests
- Store, `withClaimedLane`: a busy lane sets the message and never calls the launch. The lane is free and a queued handoff starts after a result, after `false` and after an error
- Store: a handoff that starts on release still holds the lane afterwards
- Board, for a terminal and headless: a busy lane refuses one ticket, a whole lane and the orchestrator only, with the message. No launch, queue or wait call, and checked tickets stay checked
- Board: hold the prompt file read open, then try a second launch. The second is refused, the first launches
- Board: a handoff arriving in that same gap is queued and starts afterwards
- Board: stopping at the queue, at the wait, and on a prompt file error each free the lane. The last one shows the error

### Existing tests that change
- `BoardView.test.ts`, "keeps a waiting ticket in the queue when ▶ Run finds its lane busy": new wording
- `ticketWaits.test.ts`, "Run keeps the wait while the lane is still launching": move to the board tests
- Tests that call `autoRunLane` or `autoRunLaneHeadless` directly and need the lane busy or freed must go through `withClaimedLane`. These are the `void store.autoRunLane(...)` and `autoRunning` cases in `agentRuns.test.ts`, and the helpers in `startQueue.test.ts` and `headlessStartQueue.test.ts`
- `launchRetries.test.ts`, `startRequests.test.ts`, `projects.test.ts` and `WorkflowPicker.test.ts` set `autoRunning` by hand and need no change

## Decisions
- PRD needed: it changes when agents start
- Design needed: visible text is added and changed, and the lane rule sends that to Design
- A wrapper, not separate claim and release calls: no way out of Run can forget the release, and it can't happen twice
- The launches don't claim for themselves. They have two callers, and a launch that claims would refuse the Run that already holds the lane
- One message for every case. The old ones named the wait or the queue place, but a refusal now never changes either
- A notice, not an error: today's refusals are notices, and waiting a moment fixes it
- The dialog closes on a refusal, as today. Keeping it open with its picks would be a new behaviour
- Design kept the message as written here: it names the lane, says nothing started and what to do, and fits in three lines even with a long lane name
- The app shows one notice at a time, so the other launch's own notice replaces the refusal when that launch ends. Left as is: every notice works this way, and the lane is free by then
- No automatic retry of a refused Run. The ticket asks for a message
- `orchestratorContextFor` takes the board's path (`boardContext.ts`): it read the open board, so leaving the board while Run prepares would have put the next board's lanes in the orchestrator's prompt

## Out of scope
- Everything the ticket lists as out of scope
- Two app windows launching the same lane
- Disabling Run while a lane is busy (#312)
