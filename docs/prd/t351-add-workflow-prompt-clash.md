# PRD: #351 Issue when adding a new workflow

## What we're building
Adding a published workflow always works, even when the project already has a different prompt in a same-named lane folder. The added lane gets its own prompt folder; the existing file is left alone.

## Who it's for
Anyone who publishes a workflow or swimlane in one project and reuses it in another.

## What it solves
Today one leftover or edited prompt file refuses the whole workflow, and the only way out is to find and delete or rename files by hand.

## Context
Published "Development Workflow" from Phase999/electron-app, then adding it to another project (Settings → Workflows → Published Workflows → +) failed with:
`Another lane here already has a different prompt in the "Idea" folder.`

As reported:
- Error notification "Another lane here already has a different prompt in the "Idea" folder."
- What other safeguards do we have in place regarding swapping between workflows? I created a workflow in project A and published it. Then I went to add the newly updated workflow to a different project and was unable to.

## Cause
- Every lane without a custom file path keeps its prompts in `SwimlaneAgentPrompt/<lane name>/`, shared by lane name across the whole project.
- `workflow-store:add` → `addWorkflowFromStore` → `writePrompt` (`electron/ipcHandlers.ts:307`) throws at `:321` when that folder already holds a different prompt. On add no folder counts as owned (`replacedLanes` is `[]`), so any difference refuses the whole workflow. This was a deliberate rule in #204.
- The message can be wrong: the check looks only at the file, never at whether a lane uses it.
- Files the app ignores still block. `readLaneMarkdownContext` (`electron/agentMarkdown.ts`) treats an orchestrator file containing `{{ticket_numbers}}` as an old app copy and reads it as empty, but `isAppWrittenCopy` (`ipcHandlers.ts:318`) exempts only agent files.
- The + button can't warn: `addBlockedReason` (`WorkflowStoreSection.vue`) doesn't know about file clashes.

Checked against live data (read-only, 2026-12-28). `syzr` matches the report; that it was the target project is inferred, not confirmed:
- Its only workflow is GenDev-Test, so nothing else blocks +. No lane is named "Idea"; the folder is a leftover.
- The Idea agent prompt is identical. The orchestrator file is an old app copy, differing in the project path and the app's old name.
- `Merge-Request-Review` is a real clash: its agent prompt differs and a GenDev-Test lane uses it. Skipping old app copies alone would only move the error there.

## How it should work
1. For each incoming lane, check its agent and orchestrator files together, before writing either.
2. No file, an empty file or the same content: use the default folder, as today.
3. Either file differs and the lane doesn't own it: create a new folder and write both prompts there. Name it with `freePromptCopyFolder`, as Clone does. Set both `agent_file_path` and `orchestrator_file_path`, also when a published prompt is empty.
4. The lane already owns the file (Get update, Restore, republish): overwrite it in place, as today.

This applies in the shared write path (`writePrompt` / `promptFiles.write`), so it covers workflow add, history Copy to board, `lane-store:add`, Get update, Restore and the automatic pull.

### Implementation notes
- `promptFiles.write` returns nothing today. It must report the new paths, and the repository must save them in `workflows.lanes_json` and, for the active workflow or a single lane, in `swim_lanes`. Read prompts back and compute the fingerprint from the lanes with their new paths. The fingerprint blanks both path columns, so republish and Get update still compare correctly.
- Decide ownership by resolved file path, not lane name. `ownedFolders` uses `laneFolderName(lane.name)` today. Once a lane has a separate folder, that would let an update overwrite someone else's default folder, or see a clash with its own file after a rename.
- Old app-written orchestrator copies get no special case: they count as different, so the lane gets its own folder. This replaces the Idea note to treat them as no clash, which would have overwritten the file.
- Keep two existing rules: old app-written agent copies are replaced in place, and an empty published prompt leaves an old app-written copy alone.
- An existing file that can't be read counts as a clash. Today `readLanePrompts` returns an empty string for it, so it looks free to overwrite.
- New folders must be removed by the existing `restore()` rollback.

## Safeguards today
Switching workflows
- Allowed while agents run (#293). Sessions keep going; tickets are not moved
- Tickets whose lane isn't in the target workflow are hidden until you switch back
- The outgoing workflow's lanes are saved first; typed prompts are saved to the workflow they were typed in (#308)
- A linked workflow with a newer store version updates before the switch, unless it is locked, has unpublished edits, or agents are running

Adding a published workflow
- Refused if already on the board, the name is taken, agents are running, or a prompt folder clashes (this ticket)
- All or nothing: a failure rolls back database and files. The board stays on its current workflow

Publish, Get update, Restore, Delete
- Publish refused when the store is newer, or there are no lanes. Republish offers overwrite or new
- Restore refused with unpublished edits. Get update replaces local edits
- Restore, Get update and Delete refused while agents run or the workflow is locked
- Deleting the last workflow is refused; orphaned tickets go to No Status

Known gaps, already ticketed
- #323: same-named lanes in two workflows share one prompt file, so an update through one changes the other, locked or not
- #312: + can look enabled when main will refuse for running agents

## Acceptance criteria
- [ ] Adding a published workflow succeeds when the project has a different prompt in a same-named folder, whether or not a lane uses it
- [ ] Existing prompt files are unchanged byte for byte, and existing workflows' lanes still point to them
- [ ] Each added lane reads its published agent and orchestrator prompts
- [ ] The added workflow shows no pending update or unpublished edits; a later republish reaches its separate folders
- [ ] Copying a history version behaves the same way
- [ ] Adding a published swimlane behaves the same way when the folder is a leftover or belongs to another workflow's lane
- [ ] If only one of a lane's two prompts clashes, both go to the new folder
- [ ] After a lane has its own folder, a republish that renames it, or adds another lane with its old name, doesn't overwrite any other lane's file
- [ ] A republish that brings a clashing new lane is applied on linked boards
- [ ] A failed add still leaves no files, folders or rows behind
- [ ] The "Another lane here already has a different prompt" error no longer appears for these actions

## Tests
- `electron/ipcHandlers.test.ts`: the tests that expect "different prompt" (workflow add, history copy, lane add) now expect success, a separate folder and the old file untouched
- New: leftover folder with no lane; old orchestrator copy; only one prompt clashing; republish into a separate folder; republish with a rename; republish with a clashing new lane; unreadable file; rollback
- Update `feature-map.md` (Copy to board still says the copy is refused) and note in the #204, #206 and #242 PRDs that this replaces their clash rule

## Out of scope
- Adding a published swimlane when a lane in the active workflow already uses that folder name. `assertPromptFolderFree` refuses it with a different message ("Another lane on this board already uses…"); that rule stays
- Prompt files shared by workflows already on the board, and lock coverage (#323)
- Matching the renderer's running-agent check to main's (#312)
- Cleaning up leftover prompt folders
- Adding a workflow while agents run, or renaming on add

Branch: t351-issue-when-adding
Worktree: /Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t351

## Design
Not needed. No new or changed UI: an error stops appearing, and the lane editor already shows custom file paths.

PRD file: `docs/prd/t351-add-workflow-prompt-clash.md` (on the branch)

## Open questions
None

