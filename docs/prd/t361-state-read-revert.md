# PRD — Ticket #361: path checks must not hide or revert outside edits

Audit behind this: `docs/research/t361-codebase-audit.md`.

## What we're building
Internal lookups stop calling `getState()`. They read only what they need, and leave the "last seen by the window" marker alone. Three pieces of dead code go too.

## Who it's for
Anyone whose agents, `pt` commands or second window change the board while the app is open.

## Problem
`StateRepository.getState()` does two things: it reads the whole database, and it records that the window has now seen everything (`dataVersionAtLastRead` and `baseline`). Internal callers want a small piece of the read and throw the rest away, so the window never gets it.

1. An agent changes a ticket.
2. Before the next poll, the user does something that runs a path check.
3. `hasExternalChanges()` now returns false, so the window never picks up the change.
4. The next whole-state save (board preferences, scan, path edit) writes the window's old value back.

Each of these calls also blocks the main thread for about 33 ms, growing with every ticket.

The web server has a related gap. It refuses a save from a tab with no baseline (`hasBaseline`, `electron/web/server.ts:249`), because that save would overwrite everything. After a server restart, a path check from an old tab creates a baseline, so the refusal no longer triggers.

## How it should work

| Situation | Behaviour |
|---|---|
| Outside edit, then a path check | The window still picks up the edit on its next poll or focus |
| Outside edit, path check, then a whole-state save | The outside edit is kept |
| Web server restarted, old tab runs a path check, then saves | Still refused with 409 |
| Path outside the scan folders | Rejected with the same error as today |
| Agent lookups, project creation, prompt folder checks, machine settings, release | Same results as today |

## Technical direction
Two new public reads on `StateRepository`. Neither touches `dataVersionAtLastRead` or `baseline`.

1. `scanDirectories()` returns `readUserPaths(PATH_KIND_SCAN)`.
2. `peekState()` returns the same state as `getState()`. Move the state-building part of `getState()` into it. `getState()` keeps the marker, the seeding of an empty database and the baseline, and must still take the marker before it reads. `peekState()` never seeds or writes.

| Caller | Change |
|---|---|
| `scanDirectoriesOf` (`electron/ipcHandlers.ts:234`) | `scanDirectories()`. Covers every path check, including the release ones in `main.ts` |
| `availableAgents(repository.getState())` (`electron/ipcHandlers.ts:539`, `:1284`, `:1346`) | `availableAgents({})`. The state never holds agents, so the result is the same |
| `folderUser` (`electron/lanePromptFolder.ts:44`) | `lanesOf(projectPath)`, which already includes the unassigned lane |
| `project:create` (`electron/ipcHandlers.ts:1124`) | `peekState()` |
| `storedRemoteRepoPaths` (`electron/machines.ts:145`) | `peekState()`. Rename it in the `SettingsStore` interface and its test fake |
| `boardOf` (`electron/release.ts:287`) | `peekState()` |

The last three run rarely, so a full read is fine there. Add a comment on `getState()` saying why only a handler that returns the state to the renderer may call it. The calls at `electron/ipcHandlers.ts:675`, `:682`, `:846` and `:978` do that and stay.

Delete:
- `@types/dompurify` from `package.json`, updating `bun.lock` with `bun remove`. `dompurify` ships its own types
- `readLaneMarkdown` (`electron/agentMarkdown.ts:59`), and any helper only it used
- `.button-with-icon` (`src/styles/ticket-modal.css:459`)

## Decisions
- **One `peekState()` instead of a narrow query per rare caller.** Less code, and the bug is the marker, not the read size.
- **No change to how whole-state saves compare rows.** They are correct once the marker is.
- **#348 is rechecked, not assumed fixed.** Its symptom matches, but it happened as the app quit, which may be a different path.

## Out of scope
- Loading closed tickets' descriptions on demand
- Splitting large files, removing upgrade code, removing custom agent support (#360)
- Fixing #348 if it turns out to have another cause

## Acceptance criteria
- [ ] After an outside write and then a path check, `hasExternalChanges()` is still true
- [ ] A whole-state save after those steps keeps the outside value
- [ ] On a new repository, a path check leaves `hasBaseline` false
- [ ] Tests cover the three points above and fail against today's code
- [ ] Outside `StateRepository`, `getState()` is called only by handlers that return the state to the renderer
- [ ] The three deletions are done
- [ ] `bun run typecheck` and `bun run test` pass. Keep `TMPDIR` outside the repo, or 5 or 6 tests fail for an unrelated reason
- [ ] #348's steps (outside lane move, then quit before the next poll) are tried on the fixed build with a copy of the database, never the live one. #348 is closed if the fix explains it, otherwise updated with the result

## Design
Not needed: no screen changes.

## Open questions
None
