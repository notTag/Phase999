# PRD — #357 Trash for deleted tickets, with restore

Branch `t357-trash-for-deleted` · worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t357`

This PRD is the spec. Where it differs from the earlier text on the ticket, the PRD wins. Written from the code at `93e3c532`.

## Design
Needed: a new trash dialog with its button, two new confirms, a changed delete confirm and new notices.

## What we're building
A trash per project, on the board. Deleted tickets go there and can be restored, deleted forever one by one, or all removed at once.

- #449 builds the storage: moving a ticket in and out, the list, delete forever and empty, in both ticket stores
- This ticket builds what the user sees, and makes sure a restored ticket starts no agent by itself

## Who it's for
Anyone who deletes a ticket on a board and wants it back.

## Problem it solves
Deleting a ticket destroys its description, attachments and lane history. One wrong click past the confirm loses the work.

## How it should work

### 1. Deleting
- Delete ticket keeps its place and its confirm. The question stays, and a second line says the ticket goes to the trash and can be restored from there
- The ticket's branch, worktree and running agent are left alone, as today
- Deleting takes the ticket out of the start queue and drops its scheduled launch retry, so neither can start it after a restore

### 2. Opening the trash
- The board has a control that opens this project's trash. It works with no tickets or lanes on the board, and in the desktop app and the web build
- Where it goes, and whether it shows a count, is for Design. The title strip is already full at 1280px
- The list loads each time the trash opens

### 3. The list
- Newest deleted first. Each row: `#number`, title, the lane it was in, when it was deleted
- A lane that is gone shows the name it had
- Each row has Restore and Delete forever. The dialog has Empty trash, hidden or disabled when there is nothing in it
- Empty: it says the trash is empty
- Loading failed: it says so with the reason, and never shows the "empty" text
- A row whose action is running ignores further presses
- A ticket that another window already restored or removed: say so and reload the list
- After an action the dialog stays open, and focus moves to a sensible row or button

### 4. Restoring
- No confirm. The ticket returns with everything it had, and shows on the board at once
- The notice covers whichever of these apply:

| Case | The notice says |
|---|---|
| Nothing changed | The number and the lane it is back in |
| Its lane is in no workflow of the board | It is in No status, and the name of the lane that is gone |
| Its lane is only in another workflow | Which workflow to switch to, because this one hides the ticket |
| Its number was taken | The old and the new number |
| Full auto is on for the ticket and the lane, and the lane has agent work | Its agent doesn't start by itself; use Run |

- If restoring fails, the ticket stays in the trash and the reason shows in the dialog

### 5. Delete forever and Empty trash
- Each has its own confirm, using `ConfirmDeleteModal`, with focus on Cancel. It says this can't be undone
- Delete forever names the ticket. Empty trash gives the number of tickets
- Empty trash removes the tickets that were listed when it was confirmed. One deleted meanwhile in another window stays
- Attachments go too. Branches and worktrees stay

### 6. A restored ticket starts nothing by itself
A restored ticket is **parked** until the user or an agent moves it to another lane, or an agent is started on it. While parked, no agent starts without someone asking, and the app doesn't move it on. Its Full auto setting stays as it was.

**How to tell.** The ticket needs a saved `restoredAt`. It is parked while both are true:
- it entered its current lane at or before `restoredAt` (the open entry in `laneVisits`)
- its last run didn't start after `restoredAt`

It has to be saved, not kept in the window: other windows and the next app start must know it too.

**Where to check.** Add one shared function for "Full auto may start this", meaning `isFullAuto` and not parked. Don't change `isFullAuto` itself: `agents.ts` uses it to write the prompt of an agent the user starts.

| Path | Today | For a parked ticket |
|---|---|---|
| `completionMoves`, checklist | A ticket new to the board with a finished checklist counts as just completed and moves on | Nothing changes on the ticket when it comes back |
| `completionMoves`, merged PR | A PR that merged while the ticket was in the trash moves it on at the next PR check, and the next lane's agent starts | Marked ready to move, as with Full auto off |
| `releaseTicket` in `ticketWaits.ts` | A wait that ended meanwhile starts the agent | The wait ends with the existing "is ready to run" notice |
| `waitExplanation` | "Its agent starts by itself when…" | The Full auto off text |
| `resumeOffViewMoves`, `startDeferredHandoffs`, `failedRunStartedAtIn`, `startableTicket` | A start that was parked, queued or due for a retry before the delete can still go ahead | Dropped |
| `launchProblem.ts` | Full auto on with no agent shows as a missed start | Not a missed start |
| Start request (`startRequests.ts`) | Ignores Full auto, so an old request would start the agent | A request from before the delete is gone after a restore. A new one works |
| Lane orchestrators (#442, `orchestrator.ts`) | They ask for a start when Full auto is on and the ticket has no run in the lane | They ask only when the user or the Lead says so |

- Run, Start, Retry and Auto Run by hand always work. Start and Retry go through `startFullAutoHandoffs` and its queue, which check Full auto again, so the new check must not drop them
- `fullAutoHandoffs` already skips tickets that weren't on the board before
- A run that was marked running when the ticket was deleted is checked by `reconcileAgentRuns` after the restore, as at any app start

### 7. What stays as it is
- A ticket that waits for a deleted one stops waiting, as today. Restoring doesn't put that wait back
- A GitHub issue whose ticket was deleted is imported again by the next pull, as today. Restoring the old ticket then gives two tickets for that issue
- The metrics, releases, search, counts and ticket CLIs read `tickets`, so they leave out the trash with no extra work. Check it, don't filter for it

## Needed from #449
- `restoredAt` on the ticket, set by the restore in the same transaction, in both stores
- A restore drops the saved start request and refusal
- For a lane that is gone, the new No status visit starts at `restoredAt`
- The list gives the lane's name as it was when the ticket was deleted

If #449 merges without one of these, this ticket adds it. A new column then means another schema version for the app and the server.

## Acceptance criteria
- [ ] Delete, then restore from the trash: description, checklist, labels, links, branch, worktree, attachments and lane history match what was there before
- [ ] The delete confirm says the ticket can be restored
- [ ] The trash lists only this project's tickets, newest first, and says when it is empty or couldn't load
- [ ] The trash and its contents survive an app restart
- [ ] Restore works, and its notice says so, when the lane is gone, when the lane is only in another workflow, and when the number is taken
- [ ] Delete forever and Empty trash ask first, and remove the rows and the attachment folders
- [ ] No agent starts and the ticket doesn't move after restoring, with Full auto on, a ticket with: a finished checklist, a PR that merged meanwhile, a wait that ended meanwhile, an old start request, a failed launch due for a retry, a queued start
- [ ] The same holds in a second window and after an app restart
- [ ] Run, Start and Retry start a parked ticket's agent. After that, or after a move, Full auto works as normal
- [ ] A lane orchestrator's prompt tells it not to request a start for a parked ticket unless the user or the Lead asks
- [ ] No board, count, search, metric, release, wait list or ticket CLI shows a trashed ticket
- [ ] It works in the desktop app and the web build, on SQLite and on the API
- [ ] `feature-map.md` 3.8 and 5 are updated, and the trash has its own entry in section 3
- [ ] Typecheck and tests pass

## Tests
- Shared: the parked check (restored, then moved, then run), and each path in the table in section 6
- Component: the list, empty and failed states, both confirms, each restore notice
- In the running app, on a test copy named after #357: delete, restart, restore, delete forever, empty

## Dependencies
- #449 has to merge first. Merge `main` into this branch after it
- #442 changes the orchestrator prompt. Its branch is in review; build on it once it is merged

## Out of scope
- Rows deleted by outside SQL
- Archived projects: #358. Bulk delete: #428, which should send tickets to this trash
- Trash for lanes and workflows
- Undo right after deleting, search in the trash, and automatic purge

## Decisions
- Full auto stays on after a restore, and the ticket is parked instead: turning it off would change a field the user wants back
- Parked ends at the next move or agent start, not after a set time: that is when someone has decided what happens next
- `restoredAt` is saved on the ticket: nothing saved today tells a restored ticket from any other, and other windows, restarts and orchestrators need to know
- An old start request isn't restored: it asks for something at a moment that has passed, and it isn't the user's content
- Restore has no confirm: it loses nothing and can be undone by deleting again
- The GitHub re-import stays as it is: it already happens today, and changing it is separate work
