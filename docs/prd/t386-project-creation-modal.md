# PRD: Ticket #386, status and priority in the New Project modal

## What we're building
Two dropdowns, Status and Priority, in the New Project modal. The new project's card shows the chosen values as soon as it appears.

## Who it's for
Anyone who creates projects from the Dashboard, in the desktop app or the web build.

## Problem
A project made in the modal always starts as Unknown / None. The user then has to find the new card, open it and set both values by hand.

## How it should work
1. The user opens **+ New project**. Below the path preview are Status (starts on Active) and Priority (starts on None).
2. The user fills in the name, changes either dropdown if wanted, and clicks **Create**.
3. The app makes the folder, rescans, then saves both values on the new project in one write.
4. The modal closes and the card shows both values.

What happens when a step fails:

| Case | Modal | Message |
|---|---|---|
| Folder can't be created | Stays open, all entries kept | Inline error, as today |
| Rescan fails or is cancelled, or its result can't be saved | Closes | Error banner |
| Rescan works but the new project isn't in the list | Closes | Error banner |
| Saving the two values fails | Closes | Error banner |

- The modal closes once the folder exists, because a second Create would only fail with "already exists".
- The banner names the project path and both chosen values, says they weren't saved, and gives the reason when there is one. It tells the user to set them on the card, and to run Scan first if the project isn't listed. Example: `Created /Users/me/Code/demo, but its status (Active) and priority (High) weren't saved. Run Scan, then set them on its card.`
- It uses the error banner because notices dismiss themselves and errors stay until ×.

## Code today (checked on `35a5dc1`)
- `NewProjectModal.vue` calls `createProject` in `src/stores/projects.ts`, which calls main and then `scan()`.
- `scan()` returns `true` even when saving its result failed: it ignores the result of `save()`. A `true` therefore doesn't prove the project is in the list.
- `updateProject` in the store returns nothing. On failure it sets `store.error` and doesn't throw, so the caller can't tell.
- `mergeScannedProjects` (`src/shared/projects.ts`) keeps an existing project's status and priority, so saved values survive a rescan.
- The IPC validator already accepts `status` and `priority` in one project patch, and the web bridge already has `project:update`.
- **Path mismatch, reproduced.** With a symlinked scan directory, `createProject` in `electron/newProject.ts` returned `/real/b` while the scanner recorded `/link/b`. Saving on the returned path would miss the project.

## Requirements
- R1. Move `statusOptions` and `priorityOptions` out of `DashboardView.vue` into a shared module. The Dashboard filters, the card and the modal all use them. The modal leaves out `hidden`.
- R2. The modal has labelled native `<select>`s for Status and Priority, starting on `active` and `none`, disabled while creating.
- R3. `createProject` in `electron/newProject.ts` returns the path the scanner will record: the matching scan directory as the user stored it, plus the target's path relative to that directory's real path. All safety checks keep using real paths.
- R4. The store's `createProject` takes the chosen status and priority. After the rescan it looks for the returned path in the project list, whatever `scan()` returned. Found: save both values with one `updateProject` call. Not found: show the banner.
- R5. The store's `updateProject` returns whether the save worked, so R4 can show the banner on failure. Existing callers don't change.
- R6. The banner replaces today's "Created … Run Scan to show it." notice, and keeps the scan or save error as the reason.
- R7. `project:create` keeps its current payload (name and parent directory). No schema change.
- R8. Update the **+ New project** entry in `feature-map.md`.

## Tests
- Store: the chosen values go out in one `updateProject` call for the returned path, and the project in the store has them.
- Store: rescan failed, rescan cancelled, scan result not saved, and value save failed each leave an error naming the path and both values.
- `electron/newProject.test.ts`: with a symlinked scan directory, the returned path equals the path the scanner records.
- Real app, on an isolated database: create a project with non-default values, then rescan and restart. Both values are still there. Repeat the create in the web build.

## Acceptance criteria
- Status offers Active, Ongoing, Paused, Completed, Archived and Unknown, and starts on Active
- Priority offers High, Medium, Low and None, and starts on None
- After Create, the card shows both chosen values, and they survive a rescan and an app restart
- This also holds when the scan directory is a symlink
- Both dropdowns are disabled while the project is being created
- If the folder was created but the values weren't saved, an error banner names the project and both values
- Works in the desktop app and the web build
- The tests above pass, and `feature-map.md` is updated

## Out of scope
- New status or priority values, or changes to the card's dropdowns
- Other new fields in the modal
- Status or priority for projects found by a normal scan
- Remembering the last values used, or applying unsaved values on a later scan
- Dashboard filters: a new project that doesn't match the active filters stays filtered out, as today

## Design
Mock: `Design/t386-project-creation-modal.html`, on the app's real CSS, showing 13 states. Its "NEW CSS" block goes in the scoped style of `NewProjectModal.vue`. Attached to the ticket as "Design 1". Stitch timed out with no screen.

- **Layout:** Status and Priority side by side, equal width, in the existing `.field-row` (8px gap), between the path preview and the inline error. Status first, as on the card. The modal stays 520px, and that also fits the 960px minimum window. They stack only if a dropdown would drop below 140px
- **Dropdowns:** native `<select>` with the app's own styling (border, radius, 40px height, chevron), so they match the inputs with no new styling. Labels sit above, like Name
- **Options:** Active, Ongoing, Paused, Completed, Archived, Unknown; and High, Medium, Low, None. Same order as the card
- **Creating:** all four fields dim to 0.55, the same as disabled buttons. The app has no disabled style for inputs today, so this adds one, for this modal only. Labels and the path preview stay at full strength
- **Folder not created:** the inline error shows under the dropdowns; both choices are kept
- **Keyboard:** focus still starts on Name. Tab order: Name, Parent directory, Browse, Status, Priority, Cancel, Create
- **Error banner:** the existing red banner, unchanged. Text, using the dropdown labels for the values:
	- Not listed: `Created <path>, but its status (<Status>) and priority (<Priority>) weren't saved. Run Scan, then set them on its card.`
	- Listed, save failed: `Created <path>, but its status (<Status>) and priority (<Priority>) weren't saved. Set them on its card.`
	- When there is a reason, add a blank line and `Reason: <message>`. A cancelled scan's reason is `Scan cancelled.` The banner already keeps line breaks
- **Running Scan clears the banner**, because every scan resets the error. Accepted: the user has read the values by then
- **Motion:** none added

Checked as a static mock in headless Chrome, in Solarized Light and Dark. Not checked: the running app, the open native menu, other themes and hover.

## Branch / worktree
- Branch: `t386-project-creation-modal`
- Worktree: `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t386`

## Open questions
None.
