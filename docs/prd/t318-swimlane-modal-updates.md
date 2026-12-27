# PRD — #318 Lane settings modal: remove Output and Agent sets version, hide Counts as closed

## What
Shorten the Lane settings modal (lane ⚙): delete two settings and everything behind them, delete one hint, and hide one setting by default.

| Item | Change |
|---|---|
| Output | Removed as a feature |
| Agent sets semantic version | Removed as a feature |
| Auto Run hint ("opens one new window…") | Text removed |
| Counts as closed | Hidden by default, still works |

## Who it's for
Anyone configuring a board's swim lanes, and the agents that receive the lane's prompt.

## Problem
The modal carries settings that duplicate others. A specific output can be written in the lane's agent prompt, and the Release button covers versioning. The Auto Run hint is long static text, and "Counts as closed" is set once, if ever. All of it sits between the user and the prompts and routing they came to edit.

## How it should work
1. The **Agent** section holds Agent prompt and Agent markdown file only.
2. The **Auto Run** section ends with Next Lane rules, then "Counts as closed" when shown, then the "next agent starts on the board's next refresh" hint, which stays.
3. The eye menu and the Display panel no longer list Output or Agent sets semantic version.
4. No ticket prompt has an `Output:` section or the "Semantic version: you decide…" section, whatever the lane had saved. The rest of the prompt and its order don't change.
5. "Counts as closed" starts hidden on every board, for new and existing preferences. It is hidden once: a user who shows it again keeps it.
6. It is shown again from **Display → Swim lane Settings**. While hidden there, the lane eye menu lists it disabled with "Hidden for the whole board", as for any board-hidden field. Once shown, the eye menu can hide it per lane.
7. Hiding it is display-only: saved values keep driving Metrics.
8. The Release button doesn't change.

## Implementation
- `src/components/board/LaneSettingsModal.vue`: delete the Output label, the `agentSetsVersion` template and the second Auto Run hint.
- `src/shared/tickets.ts`: delete `outputTarget` and `agentSetsVersion` from the lane type; typecheck then finds the remaining uses.
- `src/shared/agents.ts`: delete `outputInstruction`, `versionInstruction`, and their variables and entries in `sections`. Keep `quotedTrackerDatabasePath`; other code uses it.
- `src/shared/preferences.ts`
	- Drop `output` and `agentSetsVersion` from `LANE_MODAL_FIELDS`
	- Add `knownLaneModalFields?: LaneModalField[]` and `LANE_MODAL_FIELDS_HIDDEN_BY_DEFAULT = ['closesTicket']`
	- Set both in `createDefaultBoardPreferences`, and add a third `hideNewDefaultHidden` call in `withNewDefaultHidden`. That helper already does this for ticket modal fields and filter controls; no new logic
- `electron/ipcValidators.ts`: drop both keys from `LANE_PATCH_FIELDS`, and `outputTarget` from `OPTIONAL_TEXT_KEYS`.
- `electron/storage/rowMappers.ts`, and `positionedLanes` + `upsertLaneRow` in `stateRepository.ts`: stop mapping both fields.
- `evals/fixtures/board.json`: drop the two `outputTarget` entries.
- `feature-map.md`: sections on the Display panel, Lane settings modal and prompt order. Describe the behavior; no ticket numbers.

### Traps
- **`upsertLaneRow` is positional.** Remove each column from the column list, the `?` list, the `ON CONFLICT` list and the values array together. Leaving a column in `ON CONFLICT` would reset saved values; leaving it out everywhere keeps them.
- **Don't filter the two columns out of store or workflow rows.** Lane store, workflow save/switch and sync fingerprints copy whole `swim_lanes` rows. Dropping columns there changes every `synced_fingerprint`, so linked lanes would look edited. Let the old values travel as inert data. "Gone from lane store sync" means no lane field maps to them; raw row copies may still carry the columns.
- **Keep both columns in `schema.ts`**, in the table and the added-columns list. `waits_for_pull_request_merge` is the precedent for a dormant column.
- **Saved hidden lists may still hold `output` or `agentSetsVersion`.** They match no field and do nothing; no cleanup needed.

## Acceptance criteria
- [ ] Output, Agent sets semantic version and the "opens one new window" hint are gone from the modal; the first two are also gone from the eye menu and Display panel
- [ ] A lane row with `output_target` and `agent_sets_version = 1` saved produces a prompt with neither section
- [ ] Editing such a lane leaves both column values as they were
- [ ] A linked, unedited lane still reads as in sync after the update, and Publish, Get update and workflow switching still work
- [ ] "Counts as closed" is hidden for: new preferences, preferences with no lane field list, and preferences with a saved list
- [ ] Shown again from the Display panel, it stays shown after a reload
- [ ] Metrics numbers are the same before and after
- [ ] Preferences listing the removed field ids load without errors
- [ ] Release button unchanged
- [ ] Tests and typecheck pass

## Tests
- `preferences.test.ts`: add hidden-by-default, hidden-once and stays-shown checks, matching the existing "Assigned to me" ones. Update the "all shown" and hide/show cases, which use `output` or expect `[]`
- `agents.test.ts`
	- Delete the Output and version-instruction cases; update the section/order list
	- "Sends the same prompt whatever is hidden" toggles every field from the defaults, which would now *show* `closesTicket`. Start it from an empty hidden list
- `moveRules.test.ts`: two cases find the full auto section by its position before Output; it becomes the last section
- `stateRepository.test.ts`: many store and workflow cases use `outputTarget` only as a sample edit. Switch them to a surviving field, don't delete them. Add one dormant-columns case beside the `waits_for_pull_request_merge` one
- `ipcHandlers.test.ts`, `ipcValidators.test.ts`: swap the sample field
- Open the modal, eye menu and Display panel in the app on an isolated database copy

## Known effects
- Lanes that had these on lose the instruction, with no notice: 8 lanes with Output text and 3 with Agent sets semantic version, across four boards (2026-12-27). Decided; values stay in the database.
- Metrics still says `lane ⚙ → "Counts as closed"`. The setting is now hidden there until shown in Display; the eye menu says so. Metrics is out of scope, so the text stays.

## Out of scope
- Removing `closesTicket` or changing Metrics
- Dropping database columns, or any migration
- Copying Output text into agent prompts
- Letting the lane eye menu override a board-wide hidden field

## Design
Mock: `Design/t318-lane-modal-cleanup.html` (on the app's real CSS). Attached to the ticket as "Design 1". Stitch timed out with no screen.

- **Agent:** Agent prompt, then Agent markdown file. Nothing takes Output's place
- **Auto Run:** ends with Next Lane rules, then the refresh hint as the last line
- **"Counts as closed" shown again:** same place and wording as today, between Next Lane rules and the refresh hint
- **Eye menu:** 15 fields. "Counts as closed" is last, disabled, with "Hidden for the whole board" under it
- **Display → Swim lane Settings:** the same 15 fields; "Counts as closed" is last and unticked
- **No new CSS:** header, spacing and field order don't change

Checked as mock markup in the repo's Electron at 560px, light and dark; not in the running app. Not checked: expanded width, high-contrast themes.

## Open questions
None

## Branch / worktree
- Branch: `t318-swimlane-modal-updates`
- Worktree: `/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t318`
