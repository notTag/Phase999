# PRD — #358 List archived projects and restore them

Branch `t358-list-archived-projects` · worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t358`

This PRD is the spec. Where it differs from the earlier text on the ticket, the PRD wins. Written from the code at `61770b4c`; nothing was run.

## What we're building
An "Archived projects" list in the Dashboard's Dirs panel. Each row has a **Restore** button that brings back that one project with its board and tickets.

## Who it's for
Anyone who deleted a scan directory and wants one of its projects back.

## Problem it solves
Deleting a scan directory archives its projects, but nothing shows them. Today the user has to remember the folder's path and add it again, which also brings back every other archived project under it.

## How it should work

### The list
- In the Dirs panel, under the scan directories and, in the web build, under its "Add path" form
- Heading "Archived projects". The whole section is absent when there are none
- Each row: name, full path, ticket count ("1 ticket", "12 tickets", "0 tickets"), **Restore**
- Sorted by name, then path
- The count is every ticket on the project's board, in all its workflows. Tickets in the project's trash aren't counted
- The button's accessible name includes the project: "Restore web"

### Restore
1. Scan only the project's own folder, with empty hidden and third-party lists
2. If the result has a project at exactly that path, save two changes together: clear `archived` on that project, and add its path to the scan directories
3. Otherwise change nothing and say why

Only the `archived` flag changes on the project. Its name, status, priority, notes, GitHub data and marks stay as stored, and the next scan refreshes what scans always refresh.

### While it runs
A restore counts as a scan: it sets the store's `scanning` flag from before the check until the save has finished.
- Scan, Add, Add path, + New project and every Restore button are disabled by the checks they already have or get here
- The title strip shows the usual progress and **Cancel**, so a folder that never answers can be given up on
- Without this, a scan started between the check and the save would use the old scan directories, drop the restored project and delete its tickets

### Messages
They use the existing banners (`store.notice` and `store.error`).

| Case | Text |
|---|---|
| Restored | "Restored web." |
| Restored, and it is hidden | "Restored web. It's still hidden: use the Hidden filter to see it." |
| Folder missing, unreadable or not a folder | "Couldn't restore web: <the scanner's message for that path>" |
| No project file | "Couldn't restore web: /code/web has no .git, package.json or other project file, so the next scan would remove it." |
| Cancelled | "Restore cancelled." (notice) |
| The check itself fails, for example another window is scanning | The usual error |
| Save failed | The usual error |

Design may change wording and layout, but not what each message tells the user.

## Cases

| # | Case | Expected |
|---|---|---|
| 1 | No archived projects | No heading, no list |
| 2 | Last one restored | The section disappears |
| 3 | No scan directories left, archived projects exist | "No scan directories selected." and the list both show |
| 4 | Restore, then Scan | Project and tickets still there, same lanes |
| 5 | Two projects from one deleted directory, one restored | The other stays archived |
| 6 | `/a` and `/a/b` archived, `/a` restored | `/a/b` stays archived, also after a scan |
| 7 | `/a` is listed, `/a/b` is archived and restored | Both stay after a scan, because `/a/b` is its own scan directory |
| 8 | The path is already a scan directory | It isn't added twice |
| 9 | Folder gone, unreadable, or now a file | Stays archived, tickets kept, message |
| 10 | Folder exists without a project file | Stays archived, message |
| 11 | Folder has no project file but contains projects | Same as 10: only the exact path counts |
| 12 | Hidden project | The check still finds it (empty hidden list). It comes back hidden |
| 13 | Third-party project | Comes back with its mark, which is stored separately by path |
| 14 | Status was the label "Archived" | Comes back with that label. The label and the `archived` flag are unrelated |
| 15 | Project with no board or no tickets | "0 tickets", restores normally |
| 16 | Tickets in the trash | Stay in the trash |
| 17 | A scan is running | Restore is disabled, and the store action returns without doing anything |
| 18 | Scan or a second Restore during a restore | Blocked by the same flag |
| 19 | Cancel during the check | Nothing saved |
| 20 | Cancel clicked after the check, during the save | The save finishes and the project is restored. Same as Cancel during a scan's save today |
| 21 | Save fails | Still in the list, error shown, scan directories unchanged |
| 22 | Dashboard filters exclude the project | Filters stay as they are. The notice confirms the restore |
| 23 | Two projects with the same name | The path tells them apart |
| 24 | Long path | Wraps, nothing overflows |
| 25 | × on the restored project's directory later | It is archived again, like any project |
| 26 | Agents | A restore moves no ticket, so it starts no agent |

## Execution plan
No new IPC channel, no schema change, no Go server change.

1. `src/shared/projects.ts`: add `restoreProject(state, projectPath)` beside `addScanDirectory`. It clears `archived` on the exact path only and adds the path to `scanDirectories` without duplicates. Don't reuse `addScanDirectory`: it also restores nested projects (case 6)
2. `src/stores/projects.ts`:
	- getter `archivedProjects`, sorted. Correct the comment above `projects` that says no view lists them
	- action `restoreProject(path)`: return if `scanning`. Follow `scan()` for the flags, progress subscription, cancel check and `finally`. Call `phase999Api.scanProjectDirectories([path], [], [])`, look for the exact path in `result.snapshot.projects`, then `await this.save((currentState) => restoreProject(currentState, path))`
	- set the notice only if `save` returned true. It returns false and sets `error` on failure
	- take the failure whose `path` equals the project's. Failures from folders below it don't matter
	- share the setup and teardown with `scan()` only if that makes the code shorter
3. `src/views/DashboardView.vue`: the section inside `.scan-paths`, with `:disabled="store.scanning"` on Restore. Ticket count from `store.state.boards?.[path]?.tickets.length ?? 0`
4. `src/styles/base.css`: row styles from the Design lane. Reuse the panel's classes where they fit
5. `feature-map.md`:
	- 2.2: say that projects are soft deleted, and describe the list, Restore, its check and its messages
	- section 5: remove the "Nothing lists archived projects" quirk

### Tests
Name each new test with `#358`.
- `src/shared/projects.test.ts`: cases 5, 6 and 8, and a `mergeScannedProjects` after a restore that keeps the project (4)
- `src/stores/projects.test.ts`: success, no project at the path (10, 11), failure message (9), empty hidden list (12), already scanning (17), a scan refused until the save has finished (18), cancel (19), failed save (21)
- `src/views/DashboardView.test.ts`: list shown and absent (1, 2), count, Restore disabled during a scan
- In the running app, with a throwaway database and folders: delete a directory with two projects, restore one, scan, and check its tickets and lanes. Close the window afterwards

## Acceptance criteria
- [x] Archived projects are listed, and the list is gone when there are none
- [x] Restoring one puts it back on the Dashboard with all its tickets, in the lanes they were in
- [x] The project and its tickets are still there after a scan following the restore
- [x] Restoring one of two projects from the same deleted directory leaves the other archived
- [x] A project whose folder is missing, or no longer has a project file, isn't restored, and its tickets are kept
- [x] Restoring a project leaves an archived project nested inside it archived
- [x] **Restore** can't be clicked during a scan, and a scan can't start during a restore
- [x] A restore can be cancelled during its check, and then changes nothing
- [x] `feature-map.md`: 2.2 says projects are soft deleted and describes the list, and the "Nothing lists archived projects" quirk is removed

## Out of scope
- Deleting an archived project for good
- Archiving one project without deleting its scan directory
- What a scan does with other projects whose folder is missing
- **Add** restoring nested archived projects that the next scan then drops
- Two app windows on the same database, one scanning while the other saves. Scans have this gap today

## Decisions
- PRD needed: a wrong restore can delete tickets on the next scan, and the ticket left open what happens when a scan starts during a restore
- A restore counts as a scan: that reuses the existing blocking, progress and Cancel instead of adding a second flag
- `scan()` and `restoreProject()` share `runScan()`: the flags, progress, cancel check and cleanup were the same lines
- No confirmation before Restore: it destroys nothing, and × undoes it
- Dashboard filters aren't changed by a restore: the notice confirms it, and changing filters would be a surprise
- Trashed tickets stay in the trash: the user deleted them one by one, separately from the project
- The list goes in the Dirs panel, because that is where projects get archived
- A hidden project comes back hidden, since a restore changes nothing else
- Restore sits at the left of its row: at the right, an error message would cover it until dismissed
- The list scrolls above 340px: one deleted directory can archive dozens of projects, which would push the Dashboard off screen
- The restored message mentions the filters: the Dashboard opens on Active, so a restored project often doesn't show

## Design
Mock: `Design/t358-list-archived-projects.html`, 10 frames on the app's real CSS. Attached to the ticket as "Design 1". Its "NEW CSS" block goes in `base.css`, after the `.path-remove` rules. Stitch screen: `t358-archived-projects-dirs-panel` (`e024bc2313844a59b5309ed252629d39`), layout only. Where this section differs from the rest of the PRD, this section wins.

### The list
- Under a divider in the Dirs panel: "Archived projects", then "From scan directories you deleted. Their tickets and notes are kept." That line also separates it from the Archived status
- **Row:** Restore at the left, then the name in bold with the ticket count, and the full path below in monospace. Long paths wrap
- Restore is at the left, like × on the scan directories. At the right, the messages (top right, errors stay until ×) would cover it
- Restore is an outlined secondary button, 28px high and at least 96px wide, so "Restoring…" doesn't move the row
- Above 340px the list scrolls, cutting a row in half so it shows there is more. Deleting one directory can archive dozens of projects

### While it runs
- Every Restore is disabled, with the tooltip "Scanning…". The pressed one reads "Restoring…": keep its path in a ref in the view
- Progress and Cancel are in the title strip, as for a scan

### Messages
These replace the PRD's texts:

| Case | Text |
|---|---|
| Restored | "Restored web. If you don't see it, clear the filters." |
| Restored, and it is hidden | "Restored web. It's still hidden: use the Hidden filter to see it." |
| Folder missing, unreadable or not a folder | "Couldn't restore web. It stays archived with its tickets, because its folder can't be read: <the scanner's message for that path>" |
| No project file | "Couldn't restore web. /code/web has no .git, package.json or other project file, so the next scan would remove it. Add one, then restore it again." |
| Cancelled | "Restore cancelled. web is still archived." |

The first one mentions filters because the Dashboard opens filtered to Active, so most restored projects don't show at once.

### Focus after a restore
A disabled button loses focus, so put it back, but only if nothing else has taken it (`document.activeElement` is the body):
- Restored: the next row, or the one above if it was last. The row itself (`tabindex="-1"`), not its button, so a second Enter does nothing
- Nothing left: the Dirs button, or the "⋯" menu when the title strip is collapsed, as `focusOpenTab` does
- Failed or cancelled: the same project's Restore

No motion added. The delete confirm for a scan directory stays as it is.

Checked as a static mock in headless Chrome: Solarized Light at 1280px and 960px, Solarized Dark and a high-contrast palette at 960px. Not checked: the running app, real focus, screen readers, other themes, measured contrast.

## Open questions
None
