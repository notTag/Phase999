# PRD — Ticket #331: Settings panel opens too large

## What
⚙ Settings reuses its saved size only when that size fits the current window with a margin. Otherwise it opens at the default 688×520.

## Who it's for
Anyone who resized Settings in a large or maximized window and later opens it in a smaller one. All sections are affected (reported on Workflows), because they share one panel.

## Problem
- The panel covers nearly the whole app window, including the window controls and the board that is meant to stay visible and clickable behind it.
- Root cause, `src/components/UiSettingsPanel.vue`: `onMounted` reads `ui-settings-panel-size` and passes it through `clampSizeIntoViewport`, whose maximum is the full window. The default in `src/styles/panels.css` (`.ui-demo-panel`) keeps 32px free per axis; the saved size skips that.

## How it should work
| Case on open | Result |
|---|---|
| Saved width ≤ `innerWidth - 32` and height ≤ `innerHeight - 32` | Saved size, centered |
| Either axis larger than that | CSS default size on both axes, centered; `localStorage` untouched |
| Nothing usable saved | CSS default size, as today |

- The 32px is the total per axis: at least 16px per side when centered.
- Opened at the default because the saved size didn't fit: resizing the window while the panel is open does not bring the saved size back. The next open re-checks it.
- Opened at the saved size: shrinking the window clamps the panel, growing it restores the size, as today.
- Resizing by hand can still reach the window edges, and still saves. A size dragged to within the margin therefore opens at the default next time in that same window. Accepted: it follows from the ticket's Decision.

## Implementation notes
- One check in `onMounted`: assign `userSize` and `size` only when the stored size fits. Leaving `userSize` null keeps `keepInViewport` from applying the oversized value later.
- Leave `clampSizeIntoViewport` as is; `keepInViewport` still needs it.
- No CSS change, no new setting, no migration of saved values.

## Tests — `src/components/UiSettingsPanel.test.ts`
- Replace `reopens at the stored size, clamped to the viewport`: it saves 520×99999 and expects the full window height, which is the bug.
- Saved size that fits → reused.
- Saved size too large on one axis → no inline width or height, and `localStorage` unchanged.
- That oversized saved size, reopened in a window big enough → restored.
- Existing shrink/grow and hand-resize tests pass unchanged.

## Acceptance criteria
- [ ] Default 1280×840 window with 1229.99×860 saved: Settings opens at 688×520, centered, margin on every side.
- [ ] A saved size that fits is reused.
- [ ] An oversized saved size stays in `localStorage` and is restored on reopening in a large enough window.
- [ ] Resizing by hand still saves.
- [ ] Tests above pass; typecheck is clean.
- [ ] `feature-map.md` Settings panel entry: replace "reused on reopen, clamped to the window" with the fits-or-default rule.

## Design
UI ticket, so it goes to the Design lane. The panel's look, default size and controls don't change; Design only needs to confirm the default-size opening state (`Design/screenshots/3.5a-settings-panel-display.png`, `Design/DESIGN.md` Settings panel entry).

## Out of scope
- Default or minimum size, remembered position, per-section sizes, main window size.

## Open questions
None.

## Branch / worktree
- Branch: `t331-bug-workflow-modal`
- Worktree: `/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t331`
