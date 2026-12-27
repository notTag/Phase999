# #321 — Every workflow is mutable, with a user-controlled lock

The ticket's acceptance criteria are the contract. This PRD adds what the code review found and the decisions it needed.

## What
- Development Workflow loses its special status: it can be renamed, edited and deleted like any other workflow.
- Each row in Settings → Workflows gets a lock toggle that protects that workflow from rename, edit and delete.
- The row's "Delete" text button becomes a trash can icon.

## Who
Anyone who runs a board with their own workflows, or shares a board and wants a finished workflow left alone.

## Problem
The app decides which workflow is protected. Users can't remove Development Workflow when they don't use it, and can't protect the workflows they do care about.

## How it should work

### Delete and fallback
- Fallback after deleting the active workflow: the starred default, unless that is the one being deleted, else the first remaining by `position`. Use one pure helper in `src/shared/board.ts` for both the repository and the delete tooltip, so they can't disagree.
- A locked workflow can be the fallback. Switching to it doesn't edit it.
- Trash button when several reasons apply: last workflow, then locked, then agents running. The first match sets the tooltip.
- `ensureActiveWorkflow` probably needs no change: deleting sets `active_workflow_id` to the fallback, so `default` is only recreated when it is the active id. Pin this with a test.

### Lock
- Can be toggled while agents run.
- Unlocking doesn't pull a waiting store update by itself. The normal rules apply on the next load or switch.
- Board-level and per-user settings stay editable while locked: global rules, the app default orchestrator prompt, hidden lanes, lane widths, shown fields.
- Lane Publish stays allowed. So does deleting a store entry, which only unlinks lanes.

## Lane writes to guard

One private repository check, `assertWorkflowUnlocked(projectPath, workflowId)`, called inside each transaction. Error: `"<name>" is locked. Unlock it in Settings → Workflows first.`

| Repository method | When locked |
|---|---|
| `renameWorkflow`, `deleteWorkflow` | Refuse |
| `createSwimLane`, `updateSwimLane`, `reorderSwimLanes`, `deleteSwimLane` | Refuse if the active workflow is locked |
| `updateWorkflowLane` | Refuse if the named workflow is locked, active or not |
| `addLaneFromStore`, `forceLaneUpdate` | Refuse if the active workflow is locked |
| `forceWorkflowUpdate`, `restoreWorkflowStoreVersion` | Refuse |
| `pullWorkflowUpdates`, `pullLaneUpdate` (automatic) | Skip silently, still update unlocked workflows. The row shows Get update, disabled |
| `saveState` → `writeBoardChanges` | Drop lane changes, save everything else. Throwing would also lose ticket and settings edits in the same save |
| `activateWorkflow`, `cloneWorkflow`, `setDefaultWorkflow`, `publishWorkflow`, `publishLane` | Allowed |

Don't put the check in `replaceLiveLanes`, `autoSaveActiveWorkflow` or `markLaneSynced`: switching and publishing use them.

## Traps
These write to a lane as a side effect. A plain guard would break ticket work or show an error the user didn't cause.

1. **Opening lane settings.** `lane:ensure-markdown-files` fills empty prompt file paths through `updateSwimLane`. When locked, return the lane unchanged and create no files.
2. **Auto Run.** `rememberMachines` in `BoardView.vue` saves the chosen machine to the lane. When locked, use the choice for this run and don't save it.
3. **A board that was never saved.** Its default lanes are written on the first edit. If the lock is set first, that write is refused and the user can't create a ticket. Store the default lanes before setting the lock.
4. **Typed text not yet saved.** `LaneSettingsModal` saves prompt edits on close or lane change. If the workflow gets locked from another window, drop the held text and show the locked state.

## UI places to disable
Tooltip on each: `{workflow name} is locked`. Expose one `activeWorkflowLocked` value from `boardContext.ts`.

- `BoardTitlebar.vue` "+ Swim lane", `BoardLanes.vue` add button, `BoardView.vue` empty-board "Create swim lane"
- Lane reorder: `laneCanMove` in `BoardLanes.vue` covers drag and Alt+Arrow keys
- `LaneSettingsModal.vue`: name, Full auto, all per-lane fields, lane rules, Delete lane, Get update, and the orchestrator "save as app default" and "restore" buttons, which also write the lane. Text stays readable and selectable (`readonly`, not `disabled`). Done, Publish, previous/next lane and the shown-fields menu keep working
- `TicketGraph.vue`: drawing and removing Next Lane arrows, dragging nodes (position is a lane field), prompt edits in the side panel, add lane
- `SwimlaneStoreSection.vue`: **+** and "add version", through the existing blocked-reason helpers
- `WorkflowHistoryList.vue`: Restore, through `restoreBlockedReason`. Copy to board stays enabled
- `WorkflowsSettings.vue`: Rename, trash, Get update

## Implementation notes
- Schema: add `locked` to the `workflows` table in `SCHEMA_SQL` and to `ADDED_COLUMNS`. No data step, so `SCHEMA_VERSION` stays 12.
- `WorkflowSummary` gets `locked?: boolean`, filled in `workflowSummaries`.
- New `setWorkflowLocked(projectPath, workflowId, locked)`, channel `workflow:setLocked`. Follow `setDefaultWorkflow` through `bridgeApi.ts`, `preload.cts`, `webBridge.ts`, `project999Api.ts`, `ipcHandlers.ts`, the store and the API mock.
- New rows get the column default, so create, clone and add from store start unlocked. Store payloads hold lanes and prompts only, so the lock is never published.
- Icons go in `src/components/icons/`, in the style of `CopyIcon.vue`. No icon package.

## Tests
On top of the ticket's list:
- Fallback when the deleted workflow is itself the starred default
- Development Workflow stays gone after delete, reopening the database, and switching
- Each "Refuse" row in the table, plus an inactive locked workflow through `updateWorkflowLane`
- An automatic pull skips a locked workflow and still updates an unlocked one
- `saveState` on a locked board saves the ticket change and leaves lanes alone
- Traps 1 to 3
- Ticket create, move, edit and delete on a locked board
- `bun run test` and `bun run typecheck` pass

In the running app, on an isolated database copy: lock the active workflow, try every place listed above, then Auto Run a ticket.

`feature-map.md`: update the workflow picker, Rename and Delete lines, and add the lock. No ticket numbers in that file.

## Known limit
The lock is checked in the app's repository, which covers the desktop app, the web bridge and stale windows. A raw `sqlite3` write to the database file still gets through. SQL triggers could close that gap, but they would also have to let switching and publishing through. Not worth it for a guard against accidents.

## Out of scope
As listed in the ticket.

## For Design
- Lock and trash icons: size, stroke, and spacing in a row that already holds star, name, count, Get update, History and Rename
- Locked accent color, and how disabled Rename and trash look beside it, in light and dark themes
- How the lane settings modal shows it is locked. Suggestion: one line at the top, `{workflow name} is locked`, so users don't have to hover to find out

## Open questions
None
