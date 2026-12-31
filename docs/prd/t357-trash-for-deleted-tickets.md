# PRD — #357 Trash for deleted tickets, with restore

Branch `t357-trash-for-deleted` · worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t357`

This PRD is the spec. Where it differs from the earlier text on the ticket, the PRD wins. Written from the code at `93e3c532`.

## Design
Mock: `Design/t357-trash-for-deleted-tickets.html`, 15 frames on the app's real CSS. Attached to the ticket as "Design 1". Stitch timed out with no screen. Its "NEW CSS" blocks say which file they go in. Where this section differs from the rest of the PRD, this section wins.

### The button
- In the board's filter row, directly left of the graph/lanes switch: trashcan and "Trash", secondary. Tooltip: "See and restore deleted tickets"
- Not in the title strip, which is full at 1280px. The filter row wraps, and shows with no lanes and in both views
- One wrapper holds the button and the switch, so they never split over two rows
- No count: it would need loading with every board, and nothing in the trash needs attention
- Not one of the controls that right-click can hide

### The dialog
- Reuses the Open Tab dialog's shell: 560px, near the top, "Trash", × at the right, the list scrolls between header and footer. Focus starts on ×
- **Row:** `#412` and the title, at most two lines, full title on hover. Below it the lane and "Deleted " with `formatDateTime`. Restore and Delete forever at the right, both in words: the trashcan icon already means "move to the trash" in the ticket window
- **Footer:** "3 tickets", and Empty trash at the right. Only there when tickets are listed
- **Loading:** "Loading…" in place of the list
- **Empty:** "The trash is empty." and "Deleted tickets go here, and you can restore them."
- **Load failed:** "Couldn't load the trash: <reason>" and Try again
- **Busy row:** "Restoring…" or "Deleting…" on the pressed button, both buttons `aria-disabled`. Other rows keep working. While emptying, every button in the list and footer is `aria-disabled`

### Results
One line above the list, `role="status"`, or `role="alert"` for a failure. The next action replaces it. It isn't a toast: at narrow widths a toast covers the dialog's × and row buttons. If the dialog was closed before the answer came, the same text shows as a toast.

A restore's line is these parts, in this order, each only when it applies:

| Case | Text |
|---|---|
| Always | "Restored #412 to In Development." With a new number: "Restored #412 as #431 to In Development." |
| Number taken | "The number #412 was taken." |
| Lane gone (restored to "No status") | "Its lane, QA, is gone." |
| Lane only in another workflow | "That lane is in the Marketing workflow: switch to it to see the ticket." |
| Full auto would have started it | "Its agent doesn't start by itself: use Run." |

- Failed: "Couldn't restore #412: <reason>", or "Couldn't delete #412: <reason>"
- Already gone: "#412 is no longer in the trash. The list was reloaded."
- Deleted: "Deleted #412 forever." / "Deleted 3 tickets forever." If some stayed because of an error: "Couldn't delete 1 ticket: <reason>"

### Focus after an action
- A ticket left the list: the next row, or the one above if it was last. The row itself (`tabindex="-1"`), not its button, so a second Enter does nothing
- Nothing left: ×
- Failed, or a confirm cancelled: back on the button that was pressed
- Closing the dialog: the Trash button. Use `ignoreHeldKey` on Restore

### Confirms
All use `ConfirmDeleteModal`, focus on Cancel. The two for the trash open over the dialog. Escape closes only the confirm.

| Confirm | Question | Below it | Button |
|---|---|---|---|
| Delete ticket | Are you sure you want to delete ticket #412? | It goes to the trash. You can restore it from there. | Delete |
| Delete forever | Delete ticket #412 forever? | The title, then "This can't be undone. Its attachments and history go too. Its branch and worktree stay." | Delete forever |
| Empty trash | Delete 3 tickets forever? (Delete 1 ticket forever?) | "This can't be undone. Their attachments and history go too. Their branches and worktrees stay." | Empty trash |

The detail lines use `--color-text`, not the muted hint colour, because they carry the consequence.

No motion added.

Checked as a static mock in headless Chrome: Solarized Light, Solarized Dark and a high-contrast palette, and the filter row at 1280px and 960px. Not checked: the running app, real focus, screen readers, other themes, measured contrast.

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
- [x] Delete, then restore from the trash: description, checklist, labels, links, branch, worktree, attachments and lane history match what was there before
- [x] The delete confirm says the ticket can be restored
- [x] The trash lists only this project's tickets, newest first, and says when it is empty or couldn't load
- [x] The trash and its contents survive an app restart
- [x] Restore works, and its notice says so, when the lane is gone, when the lane is only in another workflow, and when the number is taken
- [x] Delete forever and Empty trash ask first, and remove the rows and the attachment folders
- [x] No agent starts and the ticket doesn't move after restoring, with Full auto on, a ticket with: a finished checklist, a PR that merged meanwhile, a wait that ended meanwhile, an old start request, a failed launch due for a retry, a queued start
- [x] The same holds in a second window and after an app restart
- [x] Run, Start and Retry start a parked ticket's agent. After that, or after a move, Full auto works as normal
- [x] A lane orchestrator's prompt tells it not to request a start for a parked ticket unless the user or the Lead asks
- [x] No board, count, search, metric, release, wait list or ticket CLI shows a trashed ticket
- [x] It works in the desktop app and the web build, on SQLite and on the API
- [x] `feature-map.md` 3.8 and 5 are updated, and the trash has its own entry in section 3
- [x] Typecheck and tests pass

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
- Trash sits in the filter row, not the title strip: the strip is full at 1280px, and an extra button there would push others into its "⋯" menu
- No count on the Trash button: it would need loading with every board, and nothing in the trash needs attention
- Restore results show in the dialog, not as a toast: a toast covers the dialog's buttons at narrow widths
- The GitHub re-import stays as it is: it already happens today, and changing it is separate work
- `restoredAt` and the rest of "Needed from #449" came with #449, so this ticket changes no schema
- A lane visit that is open in another lane than the ticket's counts as a move: the app shows a move before the store has written the new visit
- A held, parked ticket says "It was restored from the trash, so start it with Run", not the Full auto off text: Full auto is on, so that text would be wrong
- A start queued before the delete is dropped by comparing `restoredAt`, not with the parked check: Start by hand on a parked ticket uses the same queue and has to work
- No refusal is saved for a dropped start request: the restore already removed the request
- Empty trash waits while a row is busy: deleting forever could overtake a restore that is still waiting for a save
- The orchestrator's list adds parked tickets its agent ran on before the delete: it follows those, and a closed tab would otherwise be a reason to ask for a start

By the Merge Request agent, 2026-12-31:
- The dialog reads the trash again after Empty trash and after a failed action: a ticket can arrive meanwhile, and a restore can be saved while its answer gets lost
- The restore result leaves out "use Run" while the ticket's agent is still running
- With the ticket server, `restoredAt` has the server's clock and a run's `startedAt` the app's. If they differ by minutes, a run started right after a restore can still count as parked. Left as it is: `launchProblem.ts` compares the same two clocks today, and #462 covers both
