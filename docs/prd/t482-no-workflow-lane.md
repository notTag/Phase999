# PRD: "No Workflow" lane (#482)

Branch `t482-new-lane-no`, worktree `.worktrees/t482`. Code references were read on `3c1eae18`, not run. Where this differs from the ticket's notes, this PRD wins; the acceptance criteria stay as they are.

## What we're building
One extra lane per project, "No Workflow". Its tickets belong to no workflow, show on the board whichever workflow is active, and never run. The column is hidden until the user turns it on in display settings.

## Who it's for
Anyone who keeps notes, loose ideas or reminders on a board where agents work.

## Problem it solves
Today every ticket sits in a lane that an agent, script or orchestrator may act on, and most lanes disappear when another workflow is opened. There is no safe, always visible place for a ticket that is not work yet.

## How it should work

### The lane
- Fixed id `no-workflow`, name "No Workflow". Built in code, never stored: no `swim_lanes` row, no schema change, on existing projects at once
- It is not in `board.lanes`. So renaming, deleting, reordering, stacking, publishing and workflow changes can't reach it, and the stores already refuse a lane edit for an id without a row
- Both its runners are `none`, and it has no prompt, Full auto or "closes ticket"
- Column: first, left of No status, until Design says otherwise

### Showing it
- Display settings > Swimlane lists it with its ticket count, unchecked on new and existing boards
- Saved in `hiddenLaneIds` like every other lane. A new optional list records that the default was applied, so a user's choice to show it is not undone on the next load
- It gets no chip in the filter bar and no entry under "Swim lane chips": display settings is the only way to show it. The column's right-click menu can hide it
- While hidden, it is missing from Status, Move to lane, the lane filter and the "Waits for" ticket list. One exception: the Status field of a ticket that is in the lane always shows "No Workflow", or the field would be blank

### In the lane
| Part | Behaviour |
|---|---|
| Column header | Name, count, open tabs button. No Auto Run, no settings, not draggable |
| Column menu | New ticket, Hide. No "Swimlane settings" |
| Ticket window | No Run, Resume, Full auto, Waits for, Next Lane rules, or agent, model and machine fields. Go to tab, Kill agent and the last run's output stay |
| Card | No Full auto, wait, "ready to move" or "no agent started" mark |
| New ticket window | The Next Lane field is hidden while Status is No Workflow |
| Workflow field | "None". "Move to workflow" works |

### Moving in and out
- In: the stores clear Next Lane, all next lane rules, the wait, the picked hold lane and the ready mark. Creating or cloning a ticket in the lane does the same
- The ticket's own Full auto setting is kept but does nothing here. Moved out, the ticket follows the normal rules of the lane it lands in
- Values an agent writes straight into SQLite are ignored while the ticket is in the lane, not removed

## Cases

| Case | Result |
|---|---|
| Existing board, first load after the update | Column hidden, nothing else changes |
| User shows the column, restarts | Still shown |
| User hides it again with tickets in it | Tickets stay there. The count in display settings shows them |
| Switch workflow, or active workflow is locked | Same tickets. New ticket and moves work |
| Workflow without lanes | With the column shown, the board shows the columns instead of the "No swim lanes yet" page, and a lane can still be added |
| Ticket in the hidden lane is opened from Questions or a link | Opens normally. Status shows "No Workflow" and it can be moved out |
| Several tickets dragged in, or moved by right-click | All cleared and moved in one save |
| Start request for a ticket in the lane | Refused: "No Workflow has no agent work." |
| A prompt file exists in a folder for the name "No Workflow" | Still nothing starts |
| Ticket was queued to start or had a retry planned when moved in | Dropped, no agent starts |
| Run window open when the ticket is moved in | Confirming starts nothing |
| Agent or script already running when moved in | Not stopped. Its end is recorded, but moves nothing and starts nothing |
| Old session could be resumed | No Resume in the lane. Available again after moving out |
| Ticket's checklist is completed or its PR is merged | It stays. PR status still updates |
| Its GitHub issue is closed | It stays, for any close reason. Today's sync would move or remove it |
| Another ticket waits for one in the lane | Keeps waiting: the lane doesn't close tickets |
| A ticket's Next Lane, a rule or a lane's Next Lane names `no-workflow` | Ignored when read. The CLI and API refuse it as a Next Lane |
| CLI sets a Next Lane or adds a wait on a ticket in the lane | Refused with a reason that names the lane |
| CLI `ticket move --to no-workflow` and `ticket create` in it | Works, whether the column is shown or not |
| The board has its own lane named "No Workflow" | Both exist. The CLI calls the name ambiguous, so use the id |
| Workflow deleted, cloned, published, updated | Tickets in the lane unchanged |
| Ticket deleted from the lane, then restored | Back in the lane, also after a workflow switch |
| Dragging another lane to the far left | It lands right of No status. It can't pass or stack on No Workflow |
| Graph view, column shown | Node without links. A Next Lane link can't start or end there |
| Board ticket count | Counts these tickets, as it counts other hidden columns |
| Board copied from SQLite to the API | Tickets keep the lane |
| Older app version on the same data | Shows them in No status. Not prevented |

## Execution plan

1. **Lane definition**, `src/shared/board.ts`
	- `NO_WORKFLOW_LANE_ID`, `NO_WORKFLOW_LANE_NAME`, `createNoWorkflowLane()` with `agentRunner` and `orchestratorRunner` set to `none`
	- Say yes: `boardLaneById`, `boardLaneColumns` (first), `isTicketOnActiveWorkflow`, and the known ids in `normalizeBoard` and `keepParkedLaneIds`
	- Stay no: `isLaneOnBoard`, which decides valid rule targets, and `boardLanesWithUnassigned`, which feeds prompts
	- `effectiveNextLaneId`: nothing when the ticket is in the lane, and skip it as a target, the lane's own Next Lane included. `boardLaneById` now finds the lane, so without this a finished ticket could be moved in
	- `usableNextLaneRules`: none when the ticket is in the lane
	- One helper that clears the fields listed under "Moving in and out"
2. **Starts**
	- The `none` runners already make `laneHasAgentWork`, `laneStartRefusal`, `laneLaunchPlan` and the handoffs refuse. Prove it with tests before adding guards
	- Add guards where the runner isn't checked: `resumeTicketAgent`, and the Run confirm in `BoardView.vue`, which must recheck the ticket's current lane
3. **Waits**, `src/shared/ticketWaits.ts`: skip tickets in the lane in `waitingTicketsOnView`, so a leftover wait never ends with a notice. Refuse a new wait in `waitRefusal`. Cards check `isWaiting` directly in `BoardLanes.vue`
4. **GitHub sync**, `src/shared/github.ts`: leave tickets in the lane alone
5. **SQLite**, `electron/storage/stateRepository.ts`
	- `moveTicket` and `laneNamesOf` accept the id. The second covers trash and workflow deletion
	- Clear on `createTicket`, `updateTicket` and `moveTicket` when the ticket lands in the lane
	- `isLaneOnBoard` stays no
6. **API**, `server/internal/adapter/`
	- `laneOnBoard` in `tickets.go` says yes for create and move. `EditTicket` uses the same function for Next Lane, so it needs its own refusal there
	- `laneNames` in `workflows.go` gets the name. `isLaneOnBoard` in `lanestore.go` and the hold lane check in `waits.go` stay no
	- Clear in `CreateTicket`, `landInLane` and an edit that changes the lane. Refuse a new wait in `requireAllowedWait`
	- CLI, `server/internal/cli/board.go`: add the lane to its list; `nextLaneIDOf` follows the same rules as `effectiveNextLaneId`
7. **Preferences**, `src/shared/preferences.ts`: use `hideNewDefaultHidden` with a new optional `knownDefaultHiddenLaneIds`. Handle saved preferences without `hiddenLaneIds`, where that helper returns nothing. They are stored as JSON, so no schema change
8. **Board UI**, `src/components/board/` and `BoardView.vue`, following Design
	- `BoardFilters.vue` takes `laneColumns[0]` as No status. Look it up by id, or the No status toggle becomes No Workflow
	- `BoardLanes.vue`: `visibleColumns` adds only No status by id, so the new column would not show. `laneCanMove` and `useLaneDrag.ts` exclude it
	- `boardContext.ts`: `laneName`, `nextLaneOptionsFor` and `optionalChipLanes`. Add one list of lanes a ticket can be moved to, and use it in `NewTicketModal.vue`, `TicketModal.vue` and `TicketContextMenu.vue`
	- `LaneContextMenu.vue`, `TicketWaitFields.vue`, `TicketGraph.vue`, and the empty board page in `BoardView.vue`
	- `openSessions.ts`: `ticketSessions` must not show these tickets under No status
9. **Sweep**: search `UNASSIGNED_LANE_ID`, `UnassignedLaneID`, `'unassigned'` and `board.lanes.find` once more, and decide each use
10. **Docs**: `feature-map.md`. Add new database queries to `docs/dbQueryList.md`

## Tests
Test names and windows include the ticket number. Close any window afterwards.
- `board`, `moveRules`, `startRequests`, `ticketWaits`, `preferences`, `github` and `openSessions` tests: one per matching case above. Include a leftover Next Lane, rule and wait on a ticket in the lane, and a Next Lane that points at it
- `electron/storage/storage.test.ts`, which covers both stores: create, move in and out, clearing, trash and restore, deleting a workflow
- Go: refused Next Lane, refused wait, move and create. CLI: `scripts/ticket-cli-suite.mjs`
- Components: display settings, pickers with the column shown and hidden, ticket window, new ticket window, context menus, No status toggle
- In the app: `bun run test-app --ticket 482 --no-agents`. Show the column, move a ticket in, switch workflow, restart, hide, delete and restore
- `bun run typecheck`, `bun run test`, `bun run test:go-cli` and the Go tests

## Decisions
- **No stored row:** nothing to migrate, lock or repair, and every project has the lane at once
- **Runners set to `none`:** reuses the existing "nothing runs here" path instead of a check at every start
- **Ignore when read, clear on write:** agents write to SQLite directly, and a trigger would mean a schema change on both stores
- **Refuse, not drop, a Next Lane or wait set by CLI:** otherwise an agent would believe it worked
- **GitHub sync leaves these tickets alone:** the ticket says nothing automatic touches them
- **No filter bar chip:** the user asked for display settings as the only way to add the lane
- **Full auto setting kept:** the ticket lists only Next Lane, rules and wait to clear

## Related tickets
- **#471** (PRD at `c3676bd3`) leaves room for an exception so a clone keeps this lane's id. None is needed, in the app or in the server's `laneIds` checks: the lane is in no workflow's lane list, so a clone never sees it. A Next Lane that points at it is dropped by #471's existing step
- **#478, #479**: the same holds, they only change ids of workflow lanes
- **#480**: whichever merges second makes sure a ticket in this lane has no workflow saved and isn't given the active one
- **#400**: not affected

## Out of scope
Same as the ticket. Also: removing leftover values of tickets that agents moved by SQL, and support in older app versions.

## Design
Needed: new column, and changes to display settings, pickers, menus and the ticket window. To decide there: column position, how the column looks next to No status, and what the ticket window shows in place of the removed parts.

## Open questions
None
