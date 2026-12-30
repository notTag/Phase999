# PRD — Ticket #435: Setting for how many agents start at once

Waits for #403, which builds the queue. Branch `t435-setting-for-how`, worktree `.worktrees/t435`.

## What we're building
A number in Settings, **Agents starting at once**, from 1 to 10 with a default of 3. It replaces the fixed limit of 3 in #403's queue.

## Who it's for
Anyone who uses Auto Run or Full auto with many tickets, on a Mac that is faster or slower than the one the default was guessed on.

## Problem
Agents that start together can overload the Mac and make launches fail. #403 fixes that with a limit of 3, but 3 is a guess. A slow Mac may need 1 or 2, and a fast one waits for nothing.

## How it should work

| Situation | Result |
|---|---|
| Never changed, or the file is missing or broken | 3 |
| Valid number entered | Saved at once and used for the next start. No restart, no restart note |
| Raised while tickets wait | Waiting tickets start straight away, up to the new limit |
| Lowered while agents are starting | Those agents carry on. Nothing new starts until fewer than the new limit are starting |
| Empty, a fraction, or outside 1 to 10 | Not saved. The control goes back to the saved number |
| Save fails | An error shows and the control goes back to the saved number |
| Rendering is forced off (`PHASE999_DISABLE_GPU=1` or `--disable-gpu`) | The control still shows, although Rendering is hidden |
| Browser build | The control is hidden, like Rendering |
| Settings opened from another board or the Dashboard | The same number: it belongs to the Mac, not the board |
| Reset in this settings section | The number stays, as Rendering does |

- It sits next to Rendering, in the same settings section.
- The hint has to say that it limits agents *starting*, not agents running, and that it applies to every board on this Mac. Design picks the wording and the exact layout.

## Technical direction
1. **Range and default:** one definition in `src/shared/launchSettings.ts` (minimum 1, maximum 10, default 3) with one validity check. The control, the main process and the file reader all use it. If #403 already has a constant for 3, move it here and don't keep two.
2. **File:** add the limit to `launch-settings.json` (`electron/launchSettings.ts`). Read each setting on its own, so one bad value doesn't reset the other.
3. **Saving:** `writeLaunchSettings` replaces the whole file today. Make it take a partial change and merge it into the saved settings. Keep the write to a `.partial` file and the rename.
4. **IPC:** one call to read the limit and one to set it, beside `launch-settings:status` and `launch-settings:set` in `electron/main.ts`. Both check the sender. Set rejects anything that isn't a whole number from 1 to 10, then returns the saved number. Follow the rendering calls through `preload.cts`, `bridgeApi.ts` (optional) and `phase999Api.ts`.
5. **Queue:** #403 reads its limit from one place. Point that at the saved number, and after a successful save tell the queue to check for free slots.
6. **Control:** its own component beside `HardwareAccelerationSetting` in `UiSettingsPanel.vue`. Follow `OrchestratorPollStepper.vue` for the typed number, and reuse the `.poll-stepper` styles if Design picks a stepper. Follow `HardwareAccelerationSetting.vue` for the failed save.
7. **Docs:** `feature-map.md`, beside the Rendering entries, and `README.md` if it describes #403's limit.

### Watch out for
- **#403 has no code yet** (checked 2026-12-30: its branch holds only docs, and it is in the PRD lane). Points 1 and 5 rest on its ticket. Once it merges, update this branch from `main` and check two things: where the limit is read, and what makes the queue look for free slots.
- **A raised limit has to wake the queue.** If the queue only checks when a slot frees up, raising the limit does nothing until an agent is up or times out.
- **Merge the saved rendering value, not the one in use.** With `--disable-gpu`, `hardwareAcceleration` is false while the file says true. Merging the wrong one would turn rendering off for good.
- **Esc closes Settings.** Pressing it in the number field has to save or undo first, as `OrchestratorPollStepper` does by leaving the field.

## Acceptance criteria
The ticket's list stands. In addition:
- [ ] Changing the limit while rendering is forced off leaves the saved rendering setting as it was
- [ ] Raising the limit from 1 to 3 with tickets waiting starts two more without waiting for the first to be up
- [ ] An empty field goes back to the saved number
- [ ] Reset leaves the limit alone
- [ ] The control is hidden in the browser build
- [ ] The control works with the keyboard and has a name for screen readers

## Tests
- `electron/launchSettings.test.ts`: the default, 1 and 10 accepted, 0, 11, 2.5 and `"3"` read as 3, and each setting surviving a change to the other
- Component test: save, refused values, failed save, shown with rendering forced off
- Queue test: a raised limit starts waiting tickets, a lowered one stops nothing
- In the running app: change it, restart, and check that both settings are still there

## Out of scope
- The queue (#403) and headless runs (#436)
- A limit per board
- A limit on agents running at the same time
- Changing the limit by itself based on load

## Design
Needed: it adds a new control and text to Settings.

## Open questions
None.

## Design spec
Mock: `Design/t435-agents-starting-limit.html` on branch `t435-setting-for-how`, attached as Design 1. It uses the app's real CSS and shows light, dark, both ends of the range, a failed save, rendering forced off and the narrowest panel (480px).

### Layout
- A group of its own, **Agents**, in Settings → UI Settings, between Rendering and Appearance. Same shell as Rendering: small caps heading, hint, thin line below
- One row: the label on the left, a 120px wide stepper (− number +) on the right. The number can be typed
- When Rendering is hidden, Agents is the first group and nothing else moves

### Text
| Where | Text |
|---|---|
| Heading | Agents |
| Label | Agents starting at once |
| Hint | 1 to 10. Lower it if agents fail to launch. Doesn't limit how many run. Applies to every board on this Mac. |
| Failed save | Couldn't save: `<reason>`. The setting wasn't changed. Try again. |

### Behavior
- − and + save at once. A typed number saves on Enter, or when the field loses focus
- At 1, − is dimmed and does nothing. At 10, the same goes for +. Use `aria-disabled`, not `disabled`, so keyboard focus stays on the button
- An empty field, a fraction or a number outside 1 to 10 goes back to the saved number, with no error. The hint gives the range
- Esc in the field leaves it first, which saves or undoes, as in `OrchestratorPollStepper`
- Ignore −, + and typed changes while a save is running, so two saves can't finish out of order
- The error sits under the hint and goes away on the next change
- No restart note and no "Saved" message

### Accessibility
- The label is tied to the number field, and the hint is its description
- Button names: "Decrease agents starting at once" and "Increase agents starting at once"
- A hidden live text reads the new number after − or + ("4 agents", "1 agent"). The error uses `role="alert"`

### CSS (`src/styles/panels.css`)
- Reuse `.poll-stepper` as it is. Add `.agent-start-limit` to the existing `.hardware-acceleration` shell rule and to its `p` rule
- New: `.agent-start-limit-row` and the 120px stepper width. Both are in the mock under NEW CSS
- No new colors, tokens or motion
