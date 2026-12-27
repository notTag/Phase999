# #319 — Settings closes on navigation

## What
The ⚙ Settings panel closes whenever the user moves to another screen, in either direction between the projects dashboard and a board.

## Who
Anyone who opens Settings on a board or the dashboard and then navigates without closing it first.

## Problem
"← Projects" with Settings open lands on the dashboard with Settings still open on top of it. Opening a project with the dashboard's Settings open does the same on the board. The user has to dismiss a panel they already left behind, and the dashboard version shows different sections from the one they opened.

Cause: `uiDemoPanelOpen` (`src/uiDemo.ts:153`) is one module-level ref read by both `BoardView.vue` and `DashboardView.vue`. No navigation path resets it.

## How it should work
- Any completed route change closes Settings: "← Projects", opening a project, browser back/forward (web build), or a board-to-board change.
- The destination screen never paints with Settings open.
- One press of "← Projects" both navigates and closes. No confirmation.
- Esc on a board with Settings open still closes only Settings and stays on the board. A second Esc leaves, as today.
- Reopening Settings shows the last selected section (`selectedSettingsSection`). A board-only section still falls back to UI Settings on the dashboard.
- Panel size stays saved, and UI Settings values stay applied.
- ⚙ button, ✕ and the Workflows shortcut that opens Settings are unchanged within a screen.

## Acceptance criteria
- [ ] Board, Settings open → "← Projects": dashboard shows, Settings closed.
- [ ] Dashboard, Settings open → open a project: board shows, Settings closed.
- [ ] The reset lives in one place that every route change passes through, with no per-button resets.
- [ ] Opening and closing within one screen works as before, and the last selected section is kept.
- [ ] A unit test opens Settings, navigates with a real router, and expects it closed with the section kept.

## Implementation notes
- Register one `router.afterEach` hook that sets `uiDemoPanelOpen.value = false`.
- `src/main.ts` mounts the app on import, so a test can't import it. Put the hook in a small exported function in `src/uiDemo.ts` that takes the router, and call it from `main.ts` before mount.
- Add the test to the existing `src/uiDemo.test.ts`, using `createMemoryHistory`.
- Update the comment above `uiDemoPanelOpen`: open state no longer carries across routes.

## Design
No new visuals: same panel, same buttons. Design only needs to confirm the dismissal behavior above.

## Out of scope
- Other board modals. They belong to BoardView and unmount with it.
- Redesigning the Settings panel, or animating its close.

## Open questions
None.

## Branch / worktree
- Branch: `t319-if-the-ticket`
- Worktree: `/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t319`
