# PRD: Ticket #374, remember first-launch Skip and a hidden project's status

## What
Two choices the app forgets today are saved:
- **Skip** in the first-launch modal keeps the modal closed on later launches
- A project's status is kept while it is hidden, and comes back when it is un-hidden

## Who it's for
The person using the Dashboard: someone trying the app before choosing a folder, and anyone who hides projects for a while.

## Problem
- Skip only sets a local flag in `DashboardView.vue`, so the modal returns on every launch
- Hiding writes `hidden` over the status and un-hiding writes `unknown`, so the earlier status has to be remembered and set again by hand

## How it works
### Skip
1. The user clicks Skip. The modal closes at once and the choice is saved for that user
2. On later launches the modal stays closed
3. If the save fails, the modal stays closed for the session, the usual error shows, and the modal may return next launch

### Hidden project
1. Hiding, with the checkbox or the Status select, saves the current status beside `hidden`
2. Un-hiding with the checkbox puts the saved status back, or Unknown when there is none
3. Picking another status in the select un-hides with that status and drops the saved one

## Code today (read on `81c1017b`)
- Skip: `onboardingSkipped` and `onboardingOpen` in `src/views/DashboardView.vue:38`, the button at line 846; `isFirstLaunch` in `src/stores/projects.ts:471`
- Status: `setStatus` and `toggleHidden` in `src/stores/projects.ts:1465`; `isProjectHidden` in `src/shared/projectFilters.ts`; `mergeScannedProjects` in `src/shared/projects.ts`
- SQLite: `schema.ts` (`projects`, `ADDED_COLUMNS`, `SETTING_*`), `settingsOf` in `stateChanges.ts`, `peekState` and `writeProjectRow` in `stateRepository.ts`, `projectFromRow` in `rowMappers.ts`
- Go server: `projectFields` in `adapter/projects.go`, `State` and `stateFrom` in `adapter/state.go`, `columnAdditions` in `postgres/schema.go`, `postgres/schema.sql`

## Requirements
### Skip
- R1. `Phase999State` gets optional `onboardingSkipped?: boolean`, saved in `user_settings` under `onboarding_skipped` as the text `true`. Any other value or no row reads as not skipped
- R2. A store action saves it through `save`, like `saveThemeId`. `isFirstLaunch` is false when it is set
- R3. Keep the local flag in `DashboardView.vue`, so the modal closes even when the save fails. A finished scan does not save Skip: `scannedAt` already keeps the modal closed
- R4. `onboardingOpen` also requires `store.loaded`. Before the load the store holds the seed state, which counts as a first launch, so the modal could flash after Skip
- R5. Go `State` returns `onboardingSkipped` (omitted when false). Writing needs no server change: settings are saved by key

### Hidden status
- R6. `ProjectRecord` gets optional `statusBeforeHidden?: ProjectStatus`. Column: `projects.status_before_hidden`, nullable text, no default. It never holds `hidden`
- R7. One pure function in `src/shared/projects.ts` changes a project's status together with the hidden list and the saved status. `setStatus` and `toggleHidden` both use it, inside the `save` callback so a retried save toggles once:
	- to Hidden from another status: save the current status
	- to Hidden when already Hidden: change nothing saved
	- to any other status: clear the saved status
- R8. `toggleHidden` decides with `isProjectHidden`, the same check the checkbox shows. Hidden: un-hide to the saved status, else the current status when it isn't `hidden`, else Unknown. Not hidden: hide
- R9. `mergeScannedProjects` copies the saved status from the existing project. Projects the scan skips are already carried over whole
- R10. SQLite: the column in the `projects` table and in `ADDED_COLUMNS`, `projectFromRow`, and both the insert and update parts of `writeProjectRow`. Its values are positional, so check the order
- R11. Postgres: the column in `schema.sql` and a `columnAdditions` entry, so an existing server database gets it at start. Add `statusBeforeHidden` to `projectFields` as `optionalText`. Leave `projectEditFields` alone
- R12. Keep the schema version at 16 in both places
- R13. `feature-map.md`: the Hidden checkbox line, the Skip line in 2.8 and its "Shown when" line, the Status select line if needed, and remove the two quirks

## Cases
| Case | Result |
| --- | --- |
| Fresh database | Modal shows |
| Quit without Skip or a scan | Modal shows next launch |
| Skip, then reload or restart | Modal stays closed |
| Skip, save fails | Modal closed for the session, error shown, may return next launch |
| Skip, then add a folder and scan from the Dashboard | Works as today |
| Skip, then a second user on the same database | That user still sees the modal if nothing is scanned for them |
| State not loaded yet, or the load fails | No modal |
| First scan fails or is cancelled | Modal stays open, nothing saved |
| Hide and un-hide with the checkbox, each of the 6 other statuses | Same status back, `unknown` and `archived` included |
| Hide with the select, un-hide with the checkbox | Same status back |
| Hide with the checkbox, pick Paused in the select | Un-hidden as Paused, saved status cleared |
| Pick Hidden on a hidden project | Saved status kept |
| Hide Active, un-hide, set Paused, hide, un-hide | Paused, not Active |
| Restart or rescan while hidden | Saved status kept |
| The scan returns the hidden project anyway | Saved status kept (R9) |
| Scan directory removed and added back while hidden | Still hidden, saved status kept |
| Hidden before this change | Un-hides to Unknown |
| Path in the hidden list but status not hidden | Checkbox shows checked; un-checking un-hides and keeps the status. Today it sets Hidden instead |
| Hide or un-hide save fails | Previous state and error, as today |
| Path not in the snapshot | The hidden list still toggles, as today |

## Execution plan
1. Shared: the two optional fields, the status function (R7) and the `mergeScannedProjects` line, with tests
2. SQLite: column, mapper, write, setting key, `settingsOf`, `peekState`, with tests
3. Store: `setStatus`, `toggleHidden`, the Skip action, `isFirstLaunch`
4. `DashboardView.vue`: Skip calls the action and sets the local flag; `onboardingOpen` waits for `store.loaded`
5. Go server: R5 and R11, with tests. Refresh the schema fixture and seed files
6. `feature-map.md`
7. Run the TypeScript and Go tests, typecheck, then check in the running app with an isolated database. Name test windows with #374 and close them after

## Tests
- `src/stores/projects.test.ts`: "keeps the hidden list and the status in step" now expects `paused` at the end. Add the hide and un-hide cases above, and Skip with `isFirstLaunch`
- `src/shared/projects.test.ts`: the saved status survives a merge, for a project the scan returns and one it skips
- `src/shared/projectTypes.test.ts` lists the shared exports: add any new one
- `src/views/DashboardView.test.ts`: modal on first launch, closed after Skip, closed when the save fails, closed before the load. The shared setup has a scan directory, so these tests need their own state
- `stateRepository.test.ts`: both values save, reopen and clear (status only); Skip is per user, like the theme test; an older database without the column opens with its projects unchanged
- `schemaFixture.test.ts`: refresh `server/testdata/sqlite-schema.sql` with `bun run test -u` and check that only the new column changed
- Go: save and read both values through the API; `EnsureSchema` adds the column to an older database with its projects unchanged (copy the #438 test); the import carries them. Give `state-seed.sql` and `state.json` one hidden project or value for each

## Acceptance criteria
The list on the ticket, plus:
- [ ] The modal does not flash while the app loads after Skip
- [ ] Both values are kept on a server-backed board
- [ ] An existing Postgres database gets the column when the server starts

## Out of scope
As on the ticket. Also: keeping the earlier status when a status is set straight through the server's project edit route or in the database by hand.

## Risks
- An app with this change on a server without it: hiding a project fails with an "Unknown field" error, because the version check can't tell them apart. Update the server with the app. #397 and #438 added columns the same way
- An older app on the same database can leave an out-of-date saved status. The next hide from a visible status overwrites it
- `writeProjectRow` is positional: a value in the wrong place would save into another column. The save and reopen test covers it

## Decisions
- Don't raise the schema version for this ticket (16 at the time; #368 has since made it 17), unlike the "raise `SCHEMA_VERSION`" note from pointing: the column is optional, `ADDED_COLUMNS` and `columnAdditions` add it without a version change, and raising it would make older checkouts refuse to write. Same choice as #438
- `toggleHidden` follows the checkbox's own check, so a click always does what the checkbox shows
- The modal waits for the load: without it, the saved Skip can't be known yet
- Un-hiding a project on the hidden list whose status isn't Hidden keeps that status, even with an older one saved: a status changed through the API is newer than the saved one (review finding)
- Status `archived` is restored like any other. It is a label, separate from the `archived` flag on projects whose scan directory was removed

## Design
Not needed: no control, text, layout or styling changes. Skip and the Hidden checkbox stay as they are and now do what they say.

## Open questions
None.

## Branch / worktree
- Branch: `t374-remember-small-choices`
- Worktree: `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t374`
