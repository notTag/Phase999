# PRD: A publish clones a locked copy, then updates the original (#475)

Required: yes. It changes saved data in other projects and adds an API endpoint.

This PRD is the spec. Where it differs from the ticket, the PRD wins.

Branch `t475-publishing-a-workflow`, worktree `.worktrees/t475`. Code references were read on `c12c2e42`, not run. #474 merges first, so merge `main` before starting.

Words: a **linked copy** is a project's copy of a published workflow. It is **behind** when the published version is newer. The **original** is the linked copy in project B. The **clone** is the independent copy this ticket makes of it.

## What we're building
When a publish or a restore reaches a copy that is locked in project B, project B keeps its locked version as a clone and gets the updated original beside it.

## Who it's for
A user who runs one workflow in several projects and has locked it in some of them.

## Problem it solves
Since #472 a publish updates every linked copy except locked ones. Those stay behind, and project B gets neither the update nor a choice.

## How it should work
Project B is called "Shop" and has "Dev Flow" locked and active.

1. Another project publishes Dev Flow, or restores an old version of it.
2. Shop now has two workflows:
   - **Dev Flow - Shop**, the clone: the lanes, prompts and unpublished edits from before the publish. Locked, no link, still active, still the default if it was.
   - **Dev Flow**, the original: the published version. Linked, up to date, unlocked, not selected.
3. Shop's board looks the same as before. Its tickets and running agents aren't touched.
4. The next publish updates Dev Flow as usual and makes no clone, because it is no longer locked.

Both changes are saved together or not at all.

## Approach: the locked row becomes the clone
The ticket describes copying the locked workflow and then updating it in place. Do it the other way round: **keep the locked row as the clone, and add a new row for the updated original.** The user sees the same result.

| | Locked row → clone | New row → original |
|---|---|---|
| Workflow id | Kept | New |
| Name | `<name> - <project name>` | The old name |
| `locked` | Stays 1 | 0 |
| Link (`store_entry_id`, `synced_at`, `synced_fingerprint`) | Cleared | Set, in sync |
| Lanes and prompt files | Unchanged, except that swimlane links are cleared (#474) | The published lanes, in prompt files of its own |
| `#number` and place in the list | New number, last in the list | The old number and place |

Why:
- The active workflow and the default point at a workflow id, so both stay on the clone with no write
- The live lanes aren't deleted and inserted again, so no closed date can change
- No prompt file of the locked version is copied, moved or overwritten. Running agents keep reading the files they started with
- It is what #481 needs: the clone keeps the lane ids and the original can get new ones

## Cases

| Case | Result |
|---|---|
| Locked copy is active | Clone is active. Live lanes, tickets and closed dates are unchanged |
| Locked copy isn't active | The active workflow isn't touched |
| Locked copy is the default | The clone is the default. With no default, or another one, nothing changes |
| Clone name is taken, in any letter case | ` 2`, ` 3`, … is added: `Dev Flow - Shop 2` |
| Project has a blank name | The folder name is used |
| Locked copy has unpublished lane or prompt edits | The clone keeps them |
| Second publish | Updates the original. No second clone |
| User locks the original again, then a publish comes | A second clone, `Dev Flow - Shop 2` |
| Lane prompt is the same in both versions | Still two files, so an edit in one never changes the other |
| Lane has no prompt text | No folder is created |
| Publish adds or removes a lane | Only the original changes |
| Board-only lane settings (machines, script paths, No status layout) | Both have them |
| Lanes linked to published swimlanes | The original keeps the links, the clone has none (#474) |
| Agents run in project B | Done anyway, as for other workflow updates |
| Any part fails (prompt file can't be written, database error) | Nothing changes: still locked, linked and behind. New folders are removed. The publish and the other copies succeed. Tried again at the next load, workflow switch, publish or restore |
| Stored lanes of the locked copy can't be read | Fails as above. The stored text isn't rewritten |
| A lane's prompt path is outside the scan directories | Fails as above |
| Project folder is missing, or outside the scan directories | Skipped. Gets its clone at the next catch-up |
| Copies already locked and behind when this ships | Get their clone at the first load |
| User switches to the locked copy while it is behind | The clone is made first, then opened: they get the version they picked |
| User unlocks the copy before the catch-up | Normal update, no clone. Edits are replaced, as today |
| Two windows catch up at once | One clone. The second finds the copy no longer locked and behind |
| Locked copy of another entry in the publishing project | Treated the same |
| The locked copy is the one being published | Not behind afterwards, so nothing happens. Restoring it stays blocked while locked |
| "Publish as a new workflow" | Nothing is behind, so no clone |
| Tickets | Show in both workflows while both hold the same lane ids, as with any clone today. #481 changes that |
| New app, older API server | The server doesn't know the new endpoints. Locked copies stay behind, unlocked ones still update |
| Older app, new API server | Skips locked copies, as today |

## Decisions
- **The locked row becomes the clone**, for the reasons above
- **The original keeps its `#number` and its place in the list**, because `feature-map.md` says a number never changes
- **The original's prompts go to folders of their own**, `SwimlaneAgentPrompt/<Lane>-<Workflow>/`, not the clone's. The ticket suggested the reverse, which would overwrite files that running agents read
- **No new notice in project B.** The user asked for it to happen automatically, and both workflows show in the list
- **The clone keeps its lock and default; the original gets neither** (from the ticket)
- **Locked copies get their own list on the API**, because older apps read `/v1/workflow-store/updates` and would try a normal update
- **A 405 on the new list also means an empty list**, not only a 404. An older server has `DELETE /v1/workflow-store/{id}`, so it answers `GET /v1/workflow-store/locked-updates` with 405
- **No schema change**, so the app and server versions stay compatible

## Design
Done. Two visible texts change. No layout change and no new CSS. Mock: `Design/t475-locked-copy-texts.html`. Screenshot: Design 1 on the ticket.

**`RepublishChoiceDialog.vue`, Overwrite option**: three lines, each its own `span`, in this order:
1. "Update the shared entry and every project linked to it."
2. "Unpublished edits to this workflow in those projects are lost." (unchanged, keeps `republish-warning`)
3. "A project where this workflow is locked also keeps its current version, edits included, as a locked clone." (plain `span`, no warning color)

**`WorkflowHistoryList.vue`, `RESTORE_TITLE`**: "Make this the current store version. Replaces this board's lanes and prompt files now. Other linked boards are updated too and lose their unpublished edits to it. A board where this workflow is locked also keeps its current version, edits included, as a locked clone."

The sentence about locked copies comes after the warning, and says "edits included", so the warning doesn't read as if it covered the clone.

## Execution plan
1. **Merge `main`**, with #474 in it. Reuse its code that clears a lane's swimlane links.
2. **Prompt files** (`workflowPromptFiles` in `electron/ipcHandlers.ts`): add a third `SharedPrompts` value, for example `'separate-shared'`. With it, a lane whose prompt path another workflow uses always gets its own folder, also when the text is the same. `'keep-shared'` alone isn't enough: it shares the file when the text matches.
3. **SQLite** (`stateRepository.ts`, listed in `storage.ts`):
   - `boardsWithWorkflowUpdates()`: include locked copies
   - `outdatedLinkedWorkflowIds()`: stays unlocked only
   - New `outdatedLockedWorkflowIds(projectPath)`
   - New `cloneLockedWorkflow(projectPath, workflowId, promptFiles)`, one transaction:
     1. Return if the copy is no longer locked and behind
     2. `ensureActiveWorkflow`, `autoSaveActiveWorkflow`, then read the row
     3. Pick the free clone name with the same comparison as `assertWorkflowNameFree`
     4. Build the original's lanes with `boardLanesJson(entry, currentRows)`, and write its prompts with `writePromptsFromEntry`, passing **no replaced lanes**
     5. Turn the locked row into the clone: name, new number, last position, link cleared, swimlane links cleared in `lanes_json` and, if active, in `swim_lanes`
     6. Insert the original with the old name, number and position, and call `markWorkflowSynced`
   - The number has a unique index: give the clone its new number before inserting the original
4. **API server** (`server/internal/adapter/workflowstore.go`, `api/routes.go`):
   - `GET /v1/workflow-store/locked-updates`: `waitingUpdates` with `locked: 1`
   - `POST /v1/workflows/{id}/store-clone`: the same step, in two requests through `writeWorkflowPrompts`. Use `workflowWritePlan` and then empty `replacedLanes`. A copy that isn't locked, linked and behind answers `skipped`, which also makes the client's retry check (`hasMovedPast`) work
   - The clone's name is picked in the save, so the first answer needs no new field
5. **API client** (`apiStorage.ts`): `boardsWithWorkflowUpdates` merges both lists. `outdatedLockedWorkflowIds` reads the new one. A 404 there means an empty list. `cloneLockedWorkflow` calls the existing `writePrompts`.
6. **Handlers**: in `pullEachWorkflowUpdate`, after the unlocked copies, run `cloneLockedWorkflow` for each locked one through `updateEach` and `withPromptFiles(…, 'separate-shared')`. Publish, restore, load and switch already go through it.
7. **Texts** from Design, and their component tests.
8. **Docs**: `feature-map.md` 3.3 (the lines on what a Republish updates, skipped workflows, clones having no link, the lock's "Automatic store updates skip a locked workflow", and new workflows starting unlocked). `docs/api/db-query-audit.md`: both endpoints, S66 and the lock table.
9. **Check in the running app** on a throwaway profile with two projects: lock the active copy in one, publish from the other. Close it afterwards.

## Tests
Run storage and handler tests on both stores. Put `#475` in the test names.

Change, because they assert the old rule:
- `ipcHandlers.test.ts`, "leaves a locked copy behind, and updates it on the next load after unlocking"
- `storage.test.ts`, "skips a locked workflow on the automatic pull…": it expects `boardsWithWorkflowUpdates()` to be empty
- `WorkflowsSettings.test.ts` and `WorkflowStoreSection.test.ts`: the two texts

Add, through the handlers:
- Active and inactive locked copy: names, lock, link, active workflow, lanes, and prompt text of both
- Active copy with a ticket in a closing lane: ticket, lane and closed date unchanged
- Unpublished edits are in the clone
- Equal prompt text still gives two files
- Name taken, also in another letter case
- Default workflow moves with the clone; `#number` and place stay with the original
- Second publish: no second clone, and the clone's prompts are unchanged
- Restore from History
- Failure while writing prompts: still locked and behind, no new folder, other copies updated, and the next load succeeds
- Missing project folder: nothing created
- `cloneLockedWorkflow` called twice makes one clone
- API: a 404 on the new list still updates unlocked copies

Add in Go (`stores_test.go`, and the route list in `board_test.go`): the new list, prepare and save, `skipped` for an unlocked or up-to-date copy, and a 409 when the board changed in between. `/v1/workflow-store/updates` still leaves out locked copies.

## Done when
- The ticket's acceptance criteria and the cases above hold on SQLite and the API store
- Type check, lint, and all app and Go tests pass

## Risks
- A window that hasn't refreshed yet still uses the old id for the original, which is now the clone. The clone is locked, so edits are refused. Publishing it from there would add a new entry. Windows refresh by themselves through the existing outside-change check
- New prompt folders show up as uncommitted files in project B's repo, as with any clone

## Out of scope
Tickets that show in both workflows (#481), new lane ids (#471, #478), swimlane links of clones the user makes (#474), unreadable store entries (#412), a notice in project B.

## Open questions
None
