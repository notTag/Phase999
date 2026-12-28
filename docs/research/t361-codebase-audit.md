# #361 — Codebase audit: bottlenecks and code to delete

Checked at `a3ee86e` on 2026-12-28. Audit only, no app code changed.

Timings are medians of 30 runs on a copy of the live database (590 tickets, 12 boards) with Node, not inside Electron. Dead code was found with `knip`, copy-paste with `jscpd`, and each item below was then checked by search.

## Summary

- One real bottleneck, and it is also a data-loss bug: path checks read the whole database and hide outside edits.
- Little to delete: about 20 lines of dead code and one dependency. `jscpd` found one 11-line clone in 29,265 lines.
- Most of the large files were already split once (#153–#161). Splitting them again moves lines without removing any.

## 1. Path checks read the whole database and can revert outside edits (fix first)

`assertScannedProjectPath` (`electron/ipcHandlers.ts:236`) only needs the scan folders. It gets them from `repository.getState()`, which reads every ticket, lane and project, then clones the result. `ipcHandlers.ts` calls it in 21 places.

| Call | Median |
|---|---|
| `assertScannedProjectPath` today | 33 ms |
| Reading only the scan folders (`readUserPaths('scan')`) | 0.01 ms |

This runs on Electron's main thread, and the cost grows with every ticket on every board.

### The bug

`getState()` also records "the renderer has seen everything up to now" (`dataVersionAtLastRead` and `baseline`, `electron/storage/stateRepository.ts:661`). A path check throws the fresh state away, so the renderer never sees it:

1. An agent or `pt` changes a ticket.
2. Before the next 10-second poll, the user does something that runs a path check.
3. `hasExternalChanges()` now returns false, so the poll and the window-focus refresh both skip the change.
4. The next whole-state save (board preferences, a scan, a path edit) compares the renderer's old copy with the new baseline, sees a difference, and writes the old value back.

Reproduced on the copy by changing a ticket title from a second connection, then saving the older state:

| Steps | Title afterwards |
|---|---|
| Outside edit, save | outside edit kept |
| Outside edit, path check, save | **outside edit reverted** |

Ordinary ticket and lane edits are safe, because they patch the stored row.

This may be the cause of #348 (a lane move reverted nine seconds later). The symptom matches, but it has not been traced to that incident.

### Fix

- Give `StateRepository` a public `scanDirectories()` that reads only the scan folders, and use it in `scanDirectoriesOf`.
- `availableAgents(repository.getState())` (`electron/ipcHandlers.ts:539`, `:1284`, `:1346`) reads everything for `state.agents`, which `getState()` never returns. Pass `{}`: same result, no read.
- Four more callers discard the state: `project:create` (`electron/ipcHandlers.ts:1124`), `folderUser` (`electron/lanePromptFolder.ts:44`), `storedRemoteRepoPaths` (`electron/machines.ts:145`), and `boardOf` (`electron/release.ts:287`). `lanesOf(projectPath)`, or a read that leaves the baseline alone, covers them. `release.ts` uses the startup repository, not a window's, so it only wastes time.
- Rule to keep: only a handler that returns the state to the renderer may call `getState()`.
- Test: outside write, path check, then `hasExternalChanges()` is still true and a whole-state save keeps the outside value.

## 2. Safe to delete

| What | Where | Why |
|---|---|---|
| `@types/dompurify` | `package.json` | Deprecated stub. `dompurify` 3.4.8 ships its own types |
| `readLaneMarkdown` | `electron/agentMarkdown.ts:59` | No callers, tests included |
| `.button-with-icon` | `src/styles/ticket-modal.css:459` | No markup uses it |
| Needless `export` on 20 values and 40 types | `knip` list | Used only in their own file. Do it only in files already being changed |

Tools also flag these, but they are in use: `wait-on` (in a command string in `scripts/dev.mjs`), `vue-tsc`, `electron-builder`, `PULL_REQUEST_STATES` (the `pt` CLI), and the `resize-*`, `graph-dot-*`, `is-*` and `fade-*` classes (names built at runtime).

## 3. Looked at, leave alone

- **State size.** The state is 3.5 MB of JSON, and reading and serializing it takes 55 ms per refresh. Closed tickets hold 2.0 MB of the 2.6 MB of descriptions. Loading those on demand would shrink it, but search, prompts and reports would need checking, and #340/#341 redesign this read. Revisit if a refresh passes about 150 ms.
- **Board drawing.** #134 fixed this (lane map, `TicketCard`, card windowing). Not measured again.
- **Large files.** `stateRepository.ts` (2,544 lines), `ipcHandlers.ts` (1,615), `projects.ts` (1,333), `BoardView.vue` (1,041), `agentRuns.ts` (1,033), `TicketModal.vue` (1,009). #341 puts an interface over the first one, so splitting it now is wasted work.
- **Upgrade code** (`electron/userDataMigration.ts`, the `…Once()` steps in `stateRepository.ts`). This machine no longer needs it, but someone updating from an older release would lose access to their data without it.
- **`addProjectMember`.** Only tests call it. They use it to cover shared boards, so it stays.
- **Custom agents.** Nothing stores them, so the support for them does nothing today. #360 would build on it.
- **`docs/dbQueryList.md`.** 525 KB, and 390 of the 578 commits since 2026-12-14 touch it. It slows agents, not the app. It is required by the lane prompts, so changing that is a prompt decision, not part of this ticket.

## Baseline

`bun run typecheck` passes. `bun run test` passes: 2,261 tests in 127 files. Run it with `TMPDIR` outside the repo: inside it, 5 or 6 tests fail because their temporary scripts pick up the repo's `"type": "module"`.
