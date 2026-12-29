# PRD: #396 Lane Full auto off overrides the ticket

Branch `t396-relationship-between-swimlane` · worktree `.worktrees/t396`

## Verdicts
- PRD required: yes. It changes when agents start unattended, on every board
- Next lane: Design. The ticket's button, badge and hint gain an overridden state (Next Lane rule 1)

## What we're building
A ticket runs on Full auto only when its own Full auto **and** its current lane's Full auto are on. A lane that is off acts as a stop for every ticket in it, without changing the tickets.

This partly reverses #315, which made the ticket's saved value the only thing that counts. The other half of #315 stays: a lane that is on never turns on a ticket that is off.

## Who it's for
Anyone running agents on a board who wants some lanes to always wait for them, such as review or release.

## Problem it solves
Turning a lane's Full auto off stops nothing today. It only changes the starting value of new tickets, so to hold a lane the user has to turn off each ticket on its way in, then turn it back on after.

## How it should work

| Lane | Ticket | Result |
|---|---|---|
| On | On | Full auto |
| On | Off | Not Full auto |
| Off | On | Not Full auto, shown as overridden (**new**) |
| Off | Off | Not Full auto |

### Which lane counts
| Moment | Lane checked |
|---|---|
| Ticket arrives in a lane: does its agent start? | The lane it arrived in |
| Work finishes: does the ticket move on? | The lane it finished in |
| Agent starts: does its prompt get the Full auto instructions? | The lane it runs in |
| Orchestrator's list of handoff tabs | Each lane on the list, for tickets whose own Full auto is on. The orchestrator's own lane being off doesn't empty the list |

- A move from an off lane into an on lane starts that lane's agent when an agent or another process made the move. Dragging a ticket in the app starts nothing, as today
- No status follows the same rule. It has no Full auto unless one was saved for it, so it counts as off

### Changing the lane while tickets are in it
- **Off, agent running:** the agent keeps running with the prompt it has. The app doesn't move the ticket when it finishes, but the agent may still move it itself, because its prompt told it to
- **Off, handoff queued** (waiting for that lane's Auto Run to finish launching): it does not start. Nothing is running yet, so off wins
- **On:** starts nothing for tickets already there. A ticket showing `ready →` keeps the badge and waits for the user
- The ticket's saved value never changes in any of these

### What the user sees
Shown only when the ticket is on and its lane is off:
- **Ticket button:** shows that the ticket's own setting is on but not applied, and names the lane, e.g. "Off: <Lane> has Full auto off". Clicking still changes only the ticket's saved value
- **Card `auto` badge:** differs from a ticket that is really on Full auto, with the reason in its tooltip
- **Next Lane hint:** says the ticket will wait here when the work is done, and why
- The reason must reach screen readers, and must not depend on color alone

Text to replace, since both now say the opposite:
- `LANE_FULL_AUTO_EXPLANATION`: off overrides the lane's tickets. New tickets still copy the lane's value
- `TICKET_FULL_AUTO_EXPLANATION`: drop "Applies in every lane, whatever the lane's own Full auto says"

Design decides the look and final wording.

## Implementation pointers
- `isFullAuto(ticket, lane)` in `src/shared/moveRules.ts`: true when both are on. Make the lane argument required, so the compiler finds every caller
- `moveRules.ts`: `fullAutoHandoffs` and `resumeOffViewMoves` pass `toLane` from the newest board. `completionMoves` passes `currentLane`, which takes the existing `ready →` path
- `ticketAgentPrompt` (`src/shared/agents.ts`) already receives the lane
- `orchestratorPromptParts` (`src/shared/orchestrator.ts`): replace the early return with a per-lane check in the `context.lanes` filter
- `src/stores/agentRuns.ts`:
	- "Full auto paused" notice: use `currentLaneOf`
	- `startDeferredHandoffs`: it re-reads the ticket but keeps the old `toLane`. Read the lane from the current board too, and drop the handoff if `isFullAuto` is now false
- `TicketModal.vue`: the toggle must flip `ticket.fullAuto`, not the combined result. Today `openTicketIsFullAuto` serves both; split it, or a click in an off lane can never turn the ticket off
- `BoardLanes.vue` passes the badge value to `TicketCard.vue`
- No database, migration, IPC or Go server change

## Tests and docs to update
- `moveRules.test.ts`: all four table rows for handoffs, off-view moves and completion moves. "hands off a full auto ticket moved out of any lane" needs a target lane that is on. Lane fixtures without `fullAuto` now mean off, so expect other tests to need it set
- Prompt: no Full auto instructions with lane off and ticket on
- Orchestrator: the list keeps on lanes, drops off lanes, and is still built when the orchestrator's own lane is off
- Store: a queued handoff is dropped when its lane is turned off; turning a lane on starts nothing
- `TicketModal`: overridden state shown; clicking there saves `fullAuto: false`
- `feature-map.md`: every Full auto entry that says the ticket's value alone decides, including the `auto` and `ready →` badges in 3.4
- Manual, on a copy of the database, with "t396" in test titles. Close test windows afterwards

## Acceptance criteria
- [ ] A Full auto ticket that moves into an off lane stays there and no agent starts
- [ ] A Full auto ticket that finishes in an off lane gets `ready → <Next Lane>` and is not moved
- [ ] An agent started by hand in an off lane gets no Full auto instructions
- [ ] Lane and ticket changes never alter each other's saved value, and the ticket's setting applies again in a lane that is on
- [ ] Turning a lane on starts nothing. Turning it off stops no running agent, but a queued handoff doesn't start
- [ ] Button, badge and hint show the override and name the lane. The button still changes the ticket's own value
- [ ] Both tooltips describe the new rule
- [ ] New tickets still copy their lane's value

## Effect on existing boards
- Lanes are off unless someone turned them on. A board that uses only the ticket buttons **stops running unattended** after this ships, until its lanes are turned on. The release notes must say so
- On this board (2026-12-29) Merge Request Review, Release and Done are off, so Full auto tickets will wait there

## Known limit
The orchestrator's handoff tab list is written when it starts. A lane turned on later isn't on it, so the orchestrator may leave that lane's tab open.

## Out of scope
- An on lane turning on tickets that are off (#346)
- Retrying failed or missed launches (#389)
- New tickets that start with the wrong value (#347)

## Open questions
None
