# PRD — #330 Add show/hide to right-click menu

Branch `t330-add-show-hide` · worktree `/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t330`

## Verdicts
- PRD required: yes. It adds a new context menu surface (the filter bar) and has two UX conflicts to settle before code.
- Next lane: Design. It's a UI/UX change (Next Lane rule 1).

## What
- Right-click a swim lane header or a filter-bar control, then pick `Hide <name>` from the menu. The item goes away.
- Hidden items come back through the existing Display modal checkboxes. No "Show" item in menus.

## Who
- Board users who tidy their board as they work and don't want to open Display settings each time.

## Problem
- Today, hiding a column or filter control takes several steps: Display modal → find the right section → untick. Right-clicking the item takes 2 clicks.

## How it works

### Swimlane header
- `LaneContextMenu.vue` gets a third item, `Hide <lane name>`, below "Swimlane settings". It emits `hide`.
- `BoardLanes.vue` handles `hide` → `toggleLaneVisibility(lane.id)` (boardContext.ts:72) → `hiddenLaneIds`. Then the menu closes.
- Works for every lane, No status included. A hidden lane has no header, so the item always hides and never shows.

### Filter bar (new menu)
- `contextmenu` (and the context-menu key, via the existing `contextMenuTrigger.ts`) on each control opens a `FilterContextMenu`. It has the same shell as `LaneContextMenu`: `useFloatingMenu`, `focusNeighbourItem`, the `filter-popover ticket-context-menu` classes, Esc/Tab/outside-click close, and focus on the first item.
- Lazy option: generalise `LaneContextMenu` into a menu that takes a header and an item list, rather than copying it. The implementer decides.
- Items and their effects:

| Control | Menu item | Effect |
|---|---|---|
| Ticket filter box (`query`) | Hide Ticket filter box | `toggleFilterControl('query')` |
| Swim lane filter (`lanes`) | Hide Swim lane filter | `toggleFilterControl('lanes')` |
| Assigned to me (`mine`) | Hide Assigned to me | `toggleFilterControl('mine')` |
| No status chip | Hide No status | `toggleFilterControl('noStatus')` |
| GitHub Issues chip | Hide GitHub Issues | `toggleFilterControl('githubIssues')` |
| Picked lane chip | Hide <lane name> | `toggleLaneFilterChip(laneId)` (preferences.ts:243). The column stays visible |

- Built-in chip → control mapping already exists: `columnToggleControl` (BoardFilters.vue).
- Save through the same `savePreferences(...)` call that DisplaySettings.vue uses. The Display checkboxes then update straight away.

### One menu at a time
- `useBoardContextMenus.ts` adds `filterMenu`. Each `show*` clears the other two menus.
- The filter bar lives in `BoardFilters.vue`, and the lane and ticket menus live under BoardLanes. Either lift the filter menu state into the shared composable, or emit up to the parent that owns it. Opening any menu must close the others.

## Open UX questions for Design (not blockers for the user)
1. Chip wording clash: chips already have the title `Hide the <lane> column` because clicking a chip hides the column. Right-click `Hide <lane>` hides the chip instead. Pick wording that makes this clear, e.g. `Hide <lane> chip` / `Remove from filter bar`.
2. Ticket filter box is a text `<input>`. A custom menu replaces the native cut/copy/paste menu. Options: (a) open the custom menu only when the input is empty, (b) put Cut/Copy/Paste items in the custom menu, (c) skip the input and hide it only through the Display modal. Recommend (c), or a right-click target on the box's border/icon.
3. Swim lane filter while its popover is open: should right-click close the popover first? Recommend yes.

## Acceptance criteria
- Lane header menu shows `Hide <lane name>`. Picking it hides the column, which is the same as unticking it in Display → Swimlane. Works for No status.
- Every filter control in the table above opens the menu on right-click or the context-menu key, with arrow-key navigation and Esc/Tab/outside-click close.
- Each item causes the effect listed in the table. Picked lane chip leaves `hiddenLaneIds` untouched.
- State persists through board preferences. Display modal checkboxes reflect it immediately and can show the item again.
- Only one of the ticket, lane and filter menus is open at a time.
- Unit tests: new menu item in `LaneContextMenu.test.ts`; filter menu items and effects in `BoardFilters.test.ts`; mutual exclusion in `useBoardContextMenus.test.ts`. Existing context-menu tests still pass.

## Out of scope
- "Show x" menu items. Right-click menus on the workflow label, ticket count, Clear and the view switch. Graph view. New preference fields or DB/schema changes.
