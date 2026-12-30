# PRD — Ticket #433: Move the Dashboard's Metrics button into Settings

## What we're building
The Dashboard (the projects list) loses its 📊 Metrics button. The same table moves to the Dashboard's ⚙ Settings panel, as a **Metrics** section under a new **Dashboard Settings** heading.

## Who it's for
Anyone who follows several projects from the Dashboard and checks tickets closed, PRs and running agents across them.

## Problem
Metrics sits in two different places: a title strip button on the Dashboard, a Settings section on a board. The button also takes room in a strip that already folds into a ⋯ menu when narrow, and it is one of the few controls that never folds.

## How it should work

| Situation | Result |
|---|---|
| Dashboard title strip, any width | No 📊 Metrics, in the strip or the ⋯ menu |
| Dashboard → ⚙ Settings | Sidebar: Dashboard Settings (Metrics only), UI Settings, App Settings |
| Select Metrics | Pulls fresh numbers: one row per project in the filtered list, plus Total |
| Filter or search changes while it shows | Old rows clear at once, new ones load 300 ms after the last change |
| No project matches | "No projects match the current filters." |
| ↻ | Pulls fresh numbers |
| Load fails | The error shows in place of the table, as today |
| One project listed | Still no Generate report |
| Last section picked was a board-only one | The Dashboard shows UI Settings, and the board selection is kept |
| Last section picked was Metrics, on either screen | Metrics shows on the other too |
| ✕ or Escape | Closes the panel |
| Board → ⚙ Settings | Unchanged, Generate report included |

Accepted trade-offs: Metrics takes one more click than today, and the table no longer reopens by itself at launch.

## Technical direction
1. **`UiSettingsPanel.vue`:** leave `slots.metrics` out of `hasBoard`. Metrics passed with no board slot means the Dashboard. No new prop is needed, since the board always passes its other slots.
2. **Groups:** add a `dashboard` group (Dashboard Settings) holding the Metrics section, first in the list. Show it only for the Dashboard case, and `board` only when `hasBoard`. Define the Metrics section once and use it in both groups.
3. **`DashboardView.vue`:** remove `<MetricsPanel>` from the title strip. Pass it to `<UiSettingsPanel>` in `#metrics` with `metricsProjectPaths` and `scope="dashboard"`.
4. **`MetricsPanel.vue`:** remove the toggle button, `inline`, `open`, the outside-click handler and the stored open state. It loads on mount and when the paths change. `canGenerateReport` checks `scope === 'board'` in place of `inline`. `BoardView.vue` drops `inline`.
5. **Styles:** `MetricsPanel` is the only user of `.metrics-menu`, `.metrics-popover` and `.metrics-table`. Fold the `.ui-demo-panel` overrides in `panels.css` into the base rules, and remove the `.titlebar-actions > .metrics-menu > button` selector in `base.css`. Keep `.metrics-error`: `CardMetrics.vue` and `DashboardView.vue` use it.
6. **Docs:** `feature-map.md` 2.1 and the Settings panel section. Design replaces `Design/2.1-metrics-popover.png` and its row in `Design/README.md`.

### Watch out for
- **Loading must stop when the panel closes.** The section unmounts on close and on a section change, so keep clearing the reload timer on unmount.
- **Every load runs git and `gh` for each listed project.** Load only while Metrics is the section on screen. Keep the 300 ms wait.
- **A load that finishes late must not overwrite newer rows.** Keep the `latestRequest` check.
- **Reset appearance uses the same board check.** On the Dashboard it must keep resetting only the app-wide knobs.
- The old `metrics-panel-open:*` keys left in `localStorage` are harmless. Don't write a cleanup.

## For Design
- The Dashboard's Settings panel with Metrics selected: several projects plus Total, default size (688×520) and minimum size (480×280), light and dark
- The no-match message, and a long project list scrolling in the panel
- The Dashboard title strip without the button, wide and narrow
- Reuse the board's Metrics section, plus a narrow layout for the smallest panel size (see Design)

## Acceptance criteria
The ticket's list stands. In addition:
- [ ] With Metrics not on screen, the Dashboard makes no `metrics:get` call for the table
- [ ] Reset appearance on the Dashboard leaves board knobs as they were
- [ ] A board-only section picked on a board is still selected there after visiting the Dashboard's Settings

## Tests
As listed in the ticket. `MetricsPanel.test.ts` is new: it loads on mount, reloads once after quick path changes, and hides Generate report for `scope="dashboard"` with one project.

## Out of scope
The metrics data, columns and windows, the board's Metrics section, the project cards' Metrics tab, and a report covering several projects.

## Design
Mock: `Design/t433-metrics-in-dashboard-settings.html`, on the app's real CSS, 10 frames. Attached to the ticket as "Design 1". Stitch timed out with no screen.

**Changed from "Reuse the board's Metrics section as it is":** at the smallest panel size the table needs 452px and the pane has 271px, so it would scroll sideways and fail the ticket's criterion. The Dashboard gets a narrow layout for that.

- **Title strip:** the 📊 Metrics button is gone, nothing takes its place and the order of the rest is the same. It isn't in the ⋯ menu either
- **Sidebar:** Dashboard Settings (📊 Metrics), UI Settings, App Settings, with the existing group styles. The "Dashboard Settings" heading wraps to two lines at the 168px sidebar width, which is fine
- **Pane:** same heading, ↻, table and messages as the board. No Generate report
- **Wide pane:** same table, cell padding 3px in place of 3px 4px, so 16 projects with four-digit totals fit next to a scrollbar. Long names shorten, full path on hover
- **Narrow pane (under 460px):** the same table restyled in CSS only, no second template. Each project is a block:
	- Line 1: the name, full width
	- Line 2: Closed, then Today, 7d, Month, Year
	- Line 3: PRs merged, then the same four
	- Line 4: PRs open on the left, Agents on the right
	- With no PR numbers, line 3 reads "PRs —" and line 4 shows only Agents
	- One line of window names at the top. Total is the last block
- **Scrolling:** a long list scrolls in the pane, heading and ↻ included, as on the board
- **CSS:** the mock's "NEW CSS" block is the only new styling. It hangs on a `metrics-dashboard` class on the `.metrics-popover` section, set when `scope === 'dashboard'`, so the board stays as it is. If the `.ui-demo-panel` overrides are folded into the base rules, drop that prefix here too
- **Accessibility:** the narrow layout changes `display` on table elements. Check that the screen reader tree still has table, row and cell roles, and add explicit `role`s if not
- **Motion:** none added
- **Screenshots:** `Design/2.1-metrics-popover.png` and its README row record the app as built, so replace them in development with a capture of the finished section

Known, not in this ticket: the board's Metrics section has the same sideways scroll at the smallest size.

Checked as a static mock in headless Chrome: Solarized Light and Dark, 688×520 and 480×280, no sideways overflow in any frame. Not checked: the running app, other themes, keyboard use, screen readers.

## Open questions
None
