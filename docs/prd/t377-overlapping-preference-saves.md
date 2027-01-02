# PRD — Ticket #377: Overlapping board preference saves lose a change

Branch `t377-overlapping-board-preference`, worktree `.worktrees/t377`.

## What we're building
Every board preference save becomes a function of the current preferences, run inside the save queue. No caller can write back an old copy any more.

## Who it's for
Anyone using a board: people who change two settings quickly, or who change one while an orchestrator starts or stops.

## Problem
`saveBoardPreferences` queues its write, but callers build the object before the queue reaches it. Anything saved in between is overwritten. At worst this erases a `headlessOrchestrators` record: the app can no longer stop that orchestrator and may start a second one.

Reproduced on this branch on 2027-01-01 with a throwaway store test, since deleted. Both failed on today's code:
- `saveHeadlessOrchestratorRun` followed by an overlapping `saveBoardPreferences` left no orchestrator record
- two overlapping `saveBoardPreferences` calls kept only the second change

## How it should work
- Overlapping saves all keep their change, whichever caller made them and in whichever order.
- The update runs once per save, when its turn comes. Retries resend the same result.
- The project is fixed when the user acts, not when the save runs.
- The screen still changes when the save finishes. Failures still return `false` and show the same error.

## Execution plan

### 1. Type (`src/shared/preferences.ts`)
Export `type BoardPreferencesUpdate = (current: BoardPreferences) => BoardPreferences`. Use it in the store, the board context, both resize composables and the tests.

### 2. Store (`src/stores/projects.ts`)

```ts
async saveBoardPreferences(projectPath: string, update: BoardPreferencesUpdate) {
  return this.save((currentState) => {
    const currentPreferences = getBoardPreferences(currentState, projectPath)
    const nextPreferences = update(currentPreferences)
    return { ...currentState, boardPreferences: { ...currentState.boardPreferences, [projectPath]: nextPreferences } }
  })
},
```

- `saveSessionWindows` and `saveHeadlessOrchestratorRun` call it with their existing merge. The first still returns the result, the second still returns nothing.
- Delete the comment above `saveBoardPreferences`: it argues for the whole object.

### 3. Callers

| File | Change |
|---|---|
| `boardContext.ts` | `savePreferences = (update: BoardPreferencesUpdate) => store.saveBoardPreferences(projectPath.value, update)`. `toggleLaneVisibility` wraps its helper |
| `DisplaySettings.vue` | Wrap the four toggles |
| `LaneSettingsModal.vue`, `TicketModal.vue` | Wrap the one toggle |
| `useLaneResize.ts`, `useLaneHeightResize.ts` | Change the `savePreferences` type and wrap the set helper. `preferences` stays: it gives the size on screen |
| `BoardFilters.vue` | Wrap both, and make Hide one-way (below) |
| `AutoRunDefaultsSettings.vue` | `saveDefaults` takes a function of the current defaults (below). Remove `savedDefaults` and the unused `preferences` |
| `PromptProposals.vue` | Call `savePreferences` directly. Remove `savePreferencesInTurn`, `latestPreferencesSave` and the unused `BoardPreferences` import |

Wrapping means `savePreferences((current) => toggleCardField(current, field))`.

**Hide in `BoardFilters.vue`.** The right-click menu only offers Hide, but it calls a toggle. With the new save, choosing Hide twice before the first save lands would show the control again. Return `current` unchanged when it is already hidden:

```ts
const hideControl = (control: BoardFilterControl) => {
  emit('filterControlHidden', control)
  return savePreferences((current) =>
    current.hiddenFilterControls.includes(control) ? current : toggleFilterControl(current, control)
  )
}
```

`hideChip` does the same for a picked lane chip: toggle only while `current.laneFilterChipIds` still includes it.

**Defaults in `AutoRunDefaultsSettings.vue`.**

```ts
const saveDefaults = (change: (defaults: BoardAutoRunDefaults) => BoardAutoRunDefaults) =>
  savePreferences((current) => ({ ...current, autoRunDefaults: change(current.autoRunDefaults ?? {}) }))
```

`setDefault`, `setTicketAgent` and `setOrchestratorAgent` pass their existing logic as `change`.

### 4. New tests
In `projects.test.ts`, beside the #363 test:
- two overlapping `saveBoardPreferences` calls keep both changes
- `saveHeadlessOrchestratorRun` and an overlapping `saveBoardPreferences` keep the record and the preference, in both orders
- a failed save returns `false` and sets `store.error`; a save queued behind it still lands

In `AutoRunDefaultsSettings.test.ts`: collect the updates instead of applying them, pick a shell and an orchestrator agent, apply both in order, and expect both keys.

In `BoardFilters.test.ts`: two Hide choices queued before the first is saved leave the control hidden. Same for a picked lane chip.

### 5. Existing tests
- Mocks that store the object now store `update(preferences.value)`: `AutoRunDefaultsSettings`, `PromptProposals`, `useLaneHeightResize`. `BoardFilters` uses `update(store.boardPreferences(projectPath))`.
- Mocks that finish a save later call `update` when they finish, not when they are called. This applies to "keeps both of two quick dismissals" and "keeps a resize whose save is still running". In the first, both saves are now requested at once.
- `DisplaySettings` and `useLaneResize` check the saved object. Run the captured update on the mock's preferences and check the result.
- Direct store calls become updates: `projects.test.ts` (3), `agentRuns.test.ts`, `openSessions.test.ts` and `BoardFilters.test.ts`. The two that save unchanged preferences pass `(current) => current`.
- `LaneSettingsModal`, `TicketModal`, `TicketModalGoToTab` and `laneRunnerControls` tests use a bare `vi.fn()` and need no change.

### 6. Check in the running app
Use `bun run test-app --ticket 377 --no-agents`, not the user's app. Toggle two card fields quickly, pick two Auto-Run defaults quickly, resize a lane, and hide a filter control from the right-click menu. Reload and confirm that all of them stayed. Close the test app. If this is blocked, list it as not done in the PR.

### 7. Before the PR
- `docs/bugs.md`: add #377 to the "whole object copied before an earlier save finished" pattern as fixed.
- Run `bun run typecheck`, `bun run test` and `bun run build`.
- Search `src/` for `savePreferencesInTurn` and for `savePreferences(` calls that read `preferences.value`. Neither may remain.

## Cases

| Case | Expected |
|---|---|
| Two different settings changed before the first is saved | Both kept |
| Orchestrator starts, stops or ends during a preference save | Record and preference both correct |
| Same checkbox clicked twice quickly | Back to where it started. Today the second click does nothing |
| Hide chosen twice for the same control, chip or lane | Stays hidden |
| Hide chosen while Display is already hiding the same control | Stays hidden |
| Two lanes resized quickly | Both sizes kept |
| Resize whose save failed | Size stays on screen and is saved with the next resize, as in #350 |
| First save fails, second is queued | The second is applied to the stored preferences, without the failed change |
| Ticket agent changed, then a model picked from the old agent's list before the first save lands | Both picks are saved, as the ticket asks. The user can change the model again |
| Model picked, then the ticket agent changed | The agent change clears the model, as today |
| Two prompt proposals dismissed in a row | Both dismissed |
| Dismiss, then Show dismissed | Runs in order. Focus waits for the save, as today |
| Project switched while a save is queued | Saved to the project the user was on. Fixes a gap in `savePreferencesInTurn` |
| Project with no saved preferences | The update gets the defaults, as today |
| Another window changed the same preference | Out of scope |

## Acceptance criteria
The ticket's list stands, plus: choosing Hide twice before the first save lands keeps the control or chip hidden, covered by a test.

## Decisions
- PRD needed: the change touches saved data and nine callers.
- Design not needed: nothing the user sees or interacts with changes. Existing controls stop losing changes.
- Hide gets its guard where it is built on a toggle, not in a new shared helper: `BoardFilters.vue` for controls and chips, and `keepLaneHidden` in `boardContext.ts` for a lane's right-click Hide, which the PR review found.
- Unticking a Display checkbox while a right-click Hide of the same control is still saving shows it again. Accepted in review: a checkbox stays a toggle, and the result is visible and one click to change.
- Toggles stay toggles. Two clicks on a checkbox cancelling out matches what the checkbox itself does.
- A mismatched agent and model from two very quick picks is accepted. Dropping the second pick would break the ticket's own criterion.
- No optimistic update: preferences still show once saved.
