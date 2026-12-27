# #333 — "Use hardware acceleration" checkbox

## What
A "Use hardware acceleration" checkbox in Settings → UI Settings, plus a launch-time escape hatch that forces it off.

## Who
Anyone running the Project999 desktop app: users whose GPU renders fine (smoother rendering), and users on Apple Silicon GPUs that scramble text (they need it off).

## Problem
`electron/main.ts:83` calls `app.disableHardwareAcceleration()` on every launch, because some Apple Silicon GPUs scrambled the text in packaged builds. Every user pays the software-compositing cost, even where the GPU renders fine, and nobody can change it.

## How it should work
### Checkbox
- Settings → UI Settings shows "Use hardware acceleration", checked by default, on a board and on the Dashboard.
- One value for the whole app: every board and every window. Main reads it once, at launch.
- Changing it saves right away. If the save fails, the box goes back to the saved value and the panel shows the error.
- **Reset** in UI Settings leaves it alone. The Settings header tip ("Reset restores the defaults") must not claim otherwise.
- The local web build has no Electron main process, so it doesn't show the checkbox.

### Restart note
- When the saved value differs from the value the app launched with, the panel shows "Restart Project999 to apply" and a **Restart now** button.
- The note is derived from those two values, so it survives closing and reopening Settings, and goes away when the box is set back.
- Restart now quits the normal way and reopens the app. A running release command is stopped, as on ⌘Q.
- Under `bun run dev`, quitting Electron also stops Vite, so a relaunched app would have no page to load. The note shows there without the button.

### Escape hatch
- `PROJECT999_DISABLE_GPU=1` or `--disable-gpu` forces hardware acceleration off for that launch, whatever the file says. The file isn't changed.
- The checkbox then shows unchecked and disabled, with a note naming the override that is active. No restart note.
- It has to work when the UI is unreadable, so the release notes give both commands:
	- `open -a Project999 --args --disable-gpu` (quit the app first)
	- `PROJECT999_DISABLE_GPU=1 /Applications/Project999.app/Contents/MacOS/Project999`

### Storage
- `<userData>/launch-settings.json`, `{ "hardwareAcceleration": false }`, read synchronously at module load in `electron/main.ts`.
- Not `user_settings`: `StateRepository` opens only after ready and keys rows by user. Not the `project999-ui-demo` localStorage key: main can't read it.
- Missing file, unreadable file, bad JSON or a non-boolean value → on.
- Only main writes the file. Test instances (`userData` override) use their own folder, so they never touch the live one.

## Acceptance criteria
- [ ] Fresh install (no file): checkbox checked, `app.disableHardwareAcceleration()` not called.
- [ ] Uncheck → the restart note and **Restart now** appear, on both the board and the Dashboard. Restart now relaunches the app with hardware acceleration off.
- [ ] Re-check before restarting → the note goes away. Closing and reopening Settings with a pending change → the note is still there.
- [ ] The value persists across launches and applies to every window.
- [ ] **Reset** in UI Settings doesn't change the checkbox.
- [ ] `PROJECT999_DISABLE_GPU=1` and `--disable-gpu` each launch with hardware acceleration off when the file says on. The checkbox is unchecked, disabled, and names the override.
- [ ] Corrupt or missing file, or a non-boolean value, falls back to on without crashing.
- [ ] A failed save reverts the checkbox and shows the error.
- [ ] The web build shows no checkbox. `bun run dev` shows the note without the button.
- [ ] Unit tests cover the launch-setting read (default, file off, env override, flag override, bad JSON, non-boolean) and the Reset exclusion.
- [ ] `feature-map.md` 1.1 replaces "Hardware acceleration is off…" with the checkbox, the restart note and the escape hatch. `Design/DESIGN.md:155` no longer says acceleration is always off.

## Implementation notes
- New pure module `electron/launchSettings.ts`: `readLaunchSettings(userDataPath, env, argv)` and `writeLaunchSettings(userDataPath, settings)`, testable without Electron. Write to a `.partial` file and rename, as `electron/apiKeys.ts` does.
- `main.ts`: replace line 83 with `if (!launchSettings.hardwareAcceleration) app.disableHardwareAcceleration()`. It must stay after the userData override and migration (lines 47–64) and before `app.whenReady()`. Keep the comment's reason for the bug.
- Env var: add `DISABLE_GPU` to `AppVariable` in `electron/legacyNames.ts` and read it with `appVariable`.
- IPC, next to the `api-keys:*` handlers, each with `assertTrustedSender`: get (saved value, launched-with value, override name or null, can relaunch), set (reject non-booleans), relaunch. Expose them in `src/shared/bridgeApi.ts`, the preload and `src/services/project999Api.ts`. Hide the checkbox with the same presence check as `canManageApiKeys()`.
- Relaunch = `app.relaunch()` then `app.quit()`, not `app.exit()`. `app.exit()` skips `will-quit`, which is where `main.ts:474` stops running release commands.
- UI: goes in the UI Settings branch of `src/components/UiSettingsPanel.vue`, outside `UI_DEMO_CONTROLS`, so `resetUiDemo` never sees it.

## Design
Mock: `Design/t333-hardware-acceleration-setting.html`, on the app's real CSS, showing eight states. Its "NEW CSS" block goes in `src/styles/panels.css`. On the ticket, "Design 1" is the Stitch concept and "Design 2" is this mock. Where they differ, follow Design 2: Stitch shows only the restart state and gets the pane color, the sidebar icons and the Reset button's width wrong.

- **Placement:** top of UI Settings, in its own "Rendering" group, with a divider under it. The existing controls sit below under an "Appearance" heading. On a board the list scrolls, so at the bottom the checkbox and its restart note would start out of view
- **Reset:** the button now reads "Reset appearance". Header tip: "Changes save automatically as you edit, on this machine only. Reset appearance restores the defaults for the controls under Appearance."
- **Hint under the checkbox:** "Turn it off if text looks scrambled. Applies to every board and window." Tie it to the checkbox with `aria-describedby`
- **Restart note:** a `--color-surface` strip under the hint, "Restart Project999 to apply" with a secondary **Restart now** on the right. At 480px the button wraps under the text. `role="status"`. After a click the button is disabled and reads "Restarting…"
- **Override:** checkbox unchecked and disabled. The same strip reads "Off for this launch: `PROJECT999_DISABLE_GPU` is set. Reopen the app without it to change this." For the flag it names `--disable-gpu`. Add the strip to `aria-describedby`
- **Save failed:** the box goes back to the saved value, with a red `field-error` line and `role="alert"` under the hint: "Couldn't save: <reason>. The setting wasn't changed. Try again." The next change clears it. If a restart is still pending, its note stays below the error
- **`bun run dev`:** the same strip without the button
- **Web build:** no Rendering group and no divider. The "Appearance" heading stays
- **Motion:** none added. The note pushes the Appearance rows down; the checkbox doesn't move

Checked as mock markup in the repo's Electron, not in the running app: 688px and 480px, light and dark, no sideways scrolling. Not checked: high-contrast themes, focus outlines, the "Restarting…" label, and an error and a restart note together. The mock leaves out the two card alignment dropdowns.

## Risk
- Default on reverses today's always-off. Users on affected GPUs will see scrambled text after updating until they uncheck the box or use the escape hatch. Release notes must say so.
- The bug showed only in packaged builds, so check the packaged app, not just dev.
- A downloaded update installs on quit. Not verified: whether **Restart now** with an update waiting reopens the new version cleanly. Check it before release.

## Out of scope
- Per-GPU auto-detection of the scrambled-text bug.
- Other Chromium GPU switches.
- Live sync of the checkbox between two windows that both have Settings open.

## Open questions
- None.

## Branch / worktree
- Branch: `t333-add-a-use`
- Worktree: `/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t333`
