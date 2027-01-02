# PRD: A published workflow reaches every linked project at once (#472)

Required: yes. It changes saved data in other projects and replaces unpublished edits.

This PRD is the spec. Where it differs from the ticket, the PRD wins.

Branch `t472-workflow-update-logic`, worktree `.worktrees/t472`. Code references were read on `efceed50`.

Words: a **linked copy** is a project's copy of a published workflow. It is **behind** when the published version is newer. A **clone** has no link.

## What we're building
Publishing a workflow, or restoring an old version of it, updates all linked copies in the same step.

## Who it's for
A user who runs the same workflow in several projects.

## Problem it solves
Today a linked project gets the change only when the app loads or the project switches workflow. It is skipped while an agent runs there or while its copy has unpublished edits. A Full auto project can stay behind for hours.

## How it should work
1. The user publishes (Republish → Overwrite) or restores a version from History. That is saved first, as today.
2. The app then updates every copy that is behind: lanes, lane settings and prompt files. Each copy is updated on its own.
3. The publishing window gets the state read after step 2. Other windows refresh through the existing outside-change check.
4. A copy that couldn't be updated stays behind and keeps its **Get update** button. It is tried again on the next load, on that project's next workflow switch, and after any later publish or restore.

Unchanged: each project keeps its board-only lane settings, its tickets and its workflow name.

## Cases

| Case | Result |
|---|---|
| Linked copy is the active workflow | The board's lanes change at once |
| Linked copy is not active | Its stored lanes change. The active workflow isn't touched |
| Copy has unpublished lane or prompt edits | Replaced. They can't be recovered |
| Copy is locked | Skipped, stays behind (#475) |
| Locked copy is unlocked later | Updated at the next retry (step 4). Edits made in between are replaced |
| Agents or orchestrators run in the linked project | Updated anyway. Sessions keep running with the prompt they started with |
| Publish removed a lane that holds tickets | Those tickets show in No Status, as on a workflow switch. None is deleted |
| Publish changed a lane's "closes ticket" setting | Tickets in it open or close, as on a workflow switch |
| Clone of the workflow | Unchanged |
| Publish as a new workflow, or a first publish | The original's linked copies are unchanged |
| Restore from History | Linked copies get the restored version. Restore is still blocked while agents run in the project that restores |
| One copy fails, for example because a prompt file can't be written | Its lanes and prompt files go back to what they were. The publish and the other copies succeed, also other copies in the same project |
| The list of copies that are behind can't be read | The publish still succeeds |
| Project folder is missing, or is on another Mac | Skipped, stays behind. No folder or file is created |
| Project is outside the scan directories | Skipped, as today |
| Published swimlane updates | Keep today's rules: on load or switch, not while agents run, never over unpublished edits |
| Linked project is open in another window | That window refreshes by itself. It waits for its own pending saves, as today |
| Text typed in that window is saved after the update | Saved as a new unpublished edit on the new version |
| First load after this ships | Copies already behind are updated, including those with unpublished edits |

## Decisions
- **Update all copies that are behind**, not only those of the entry just published. It needs no new query, and retries earlier failures
- **Same rule for publish, restore, load and switch**, so a retry can't be stopped by the edits or agents that no longer count
- **No new notice** when a copy fails. The **Get update** button already shows it
- **Manual Get update stays blocked while agents run.** It is now only needed after a failure or an unlock, and a reload does the same
- **No Go server change.** `POST /v1/workflows/{id}/store-update` with `force: true` already ignores edits and refuses a locked copy. Its `currentPrompts` path stays, for older apps
- **No schema change**
- **SQLite saves the live lanes before an update** (In Development). Without the edit check, a script path or prompt path that an outside writer set straight in the database would be lost
- **A failed copy's rollback skips files that didn't change** (In Development). A read-only prompt file made the rollback itself fail and left new folders behind, and the retry on every load would have added more
- **An automatic update never rewrites a prompt file another workflow on the board uses** (review). The user accepted losing edits to the linked workflow only. The linked lane moves to its own folder instead. Get update, Restore and swimlane updates keep today's rule, because the user starts them or they are out of scope
- **Prompt files that link outside the scan directories are never written** (review). The edit check used to skip them by accident. It applies to every prompt write from a published entry, because no caller should write there
- **The API store checks again that a copy is behind right before the update** (review). Otherwise an update from an old list could replace edits made after another window had updated the copy

## Design
Settled. Mock: `Design/t472-workflow-update-logic.html` (light, dark, high contrast). No layout change.

| Where | Now | New |
|---|---|---|
| `RepublishChoiceDialog.vue`, Overwrite option | Update the shared entry. Projects linked to it can get the update. | Update the shared entry and every project linked to it, except where this workflow is locked. |
| Same option, new second `<span class="republish-warning">` | – | Unpublished edits to this workflow in those projects are lost. |
| `WorkflowHistoryList.vue`, `RESTORE_TITLE` | …now; other linked boards pick it up on next load. | Make this the current store version. Replaces this board's lanes and prompt files now. Other linked boards are updated too, except where this workflow is locked, and lose their unpublished edits to it. |

- The warning has its own line and a stronger color than the description (UX-07). Its CSS is marked NEW CSS in the mock and goes after `.republish-option span`. Lowest contrast in the 17 themes: 5.67 (Solarized Light)
- Locked copies are mentioned, because "every project linked to it" would be wrong without it. #475 changes that part of both texts
- The similar text in `SwimlaneStoreSection.vue` is about swimlanes and stays

## Execution plan
1. **Storage** (`storage.ts`, `stateRepository.ts`, `apiStorage.ts`): copy the shape of the swimlane pull, `outdatedLinkedLaneIds` and `pullLaneUpdate`.
   - Add `outdatedLinkedWorkflowIds(projectPath)`. SQLite: the query now inside `pullWorkflowUpdates`. API: `updates[projectPath] ?? []` from `/v1/workflow-store/updates`
   - Replace `pullWorkflowUpdates` with `pullWorkflowUpdate(projectPath, workflowId, promptFiles)`. SQLite: one transaction; return if the copy is locked or no longer behind, otherwise `applyWorkflowStoreEntry`, with no edit check. API: `writePrompts` with `force: true`
   - Keep `hasUnpublishedEdits`: Restore uses it
2. **Handlers** (`electron/ipcHandlers.ts`):
   - Move the running-agents check out of `pullSharedUpdates`, so that only the swimlane pull uses it
   - In `pullSharedUpdates`, also skip a project whose folder doesn't exist
   - Add `pullEachWorkflowUpdate`, like `pullEachLaneUpdate`: one `withPromptFiles` and one `try` per workflow
   - `workflow-store:publish` and `workflow-store:restore`: after saving, pull all projects from `boardsWithWorkflowUpdates()`, then return a fresh `getState()`. An error while pulling must not fail the call
   - `project-state:get` and `workflow:activate` get the new rules through the shared function
3. **Texts** from Design, and their component tests
4. **`feature-map.md`** 3.3: the "Linked boards pick up a republish…" line, the Restore line, and the "Automatic store updates skip a locked workflow" line, which names load and switch as the only retries
5. **Check in the running app**, on a throwaway profile with two projects: publish in one window while the other project is open in a second window. Close both afterwards

## Tests
Run the storage and handler tests on both stores.

Change, because they assert the old rule:
- `storage.test.ts`: "never overwrites unpublished local edits on pull…" and "leaves a pull pending while the active workflow has unpublished lane edits" → edits are replaced
- `ipcHandlers.test.ts`: "pulls a republish into the other board on load…" → updated by the publish itself, and `# Target edit` is replaced
- Other callers of `pullWorkflowUpdates` in `storage.test.ts` → the new method

Add, through the handlers:
- Publish updates an active and an inactive linked copy, lanes and prompt files, and the returned state shows neither as behind
- The same with an agent running in the linked project, while a swimlane update there still waits
- Board-only lane settings are kept
- A ticket in a removed lane still exists
- Locked copy unchanged and behind
- Clone unchanged
- Publish as new leaves the original's copies unchanged
- Restore reaches the linked copy
- One copy fails: publish succeeds, the other copy is updated, the failed one has its old prompt files and is updated on the next load
- Missing project folder: not created, copy stays behind

## Done when
- The ticket's acceptance criteria and the cases above hold on SQLite and the API store
- Type check, lint and all tests pass

## Risks
- A store entry with unreadable lanes would now reach all projects at once. #412 covers refusing it
- On the API store, two Macs that both have the project folder: the Mac that publishes writes its own prompt files and marks the copy as updated, so the other Mac's files stay old. Load and switch already do this today. Not fixed here
- Updated prompt files show up as uncommitted changes in the linked projects' repos, as today, but now also while agents work there

## Out of scope
Locked copies (#475), a clone's swimlane links (#474), separate lanes per workflow (#471), swimlane update timing, unreadable entries (#412), merging edits.

## Open questions
None
