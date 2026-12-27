# #322 — Workflow settings updates

## What
In Settings → Workflows, Rename and History move off every workflow row and join Create, Publish and Clone as tiles. Rows in the workflow lists highlight as one unit on hover.

## Who
Anyone managing a board's workflows or reusing published workflows and lanes.

## Problem
- Every row repeats History and Rename, which crowds the name and splits workflow actions between the rows and the tiles below.
- Hover covers only the name button, so a row doesn't read as one item. The published lists have no hover at all.

## How it should work

### Tiles
- Order: Create, Publish/Republish, Clone, Rename, History. All use the existing tile style.
- One row at the default Settings width (688px). At narrower widths the tiles wrap, because five don't fit at the 480px minimum.
- **Rename** opens the inline name field on the active workflow's row, focused and selected. Validation, Enter/✓, Escape and focus-leave work as today. To rename another workflow, switch to it first.
- **History** opens or closes the active workflow's version list under its row. If that workflow was never published, the tile is disabled with today's tooltip.
- The tiles are named `Rename <name>` and `History of <name>` for screen readers. History keeps `aria-expanded`.
- All tiles stay hidden while the Create/Clone name field is open, as today.
- Get update and Delete stay on the rows.

### Two cases the ticket doesn't cover
- **Switching workflow closes an open History list.** Otherwise the old workflow's list stays open with no button to close it.
- **Opening History scrolls the list into view.** The workflow list scrolls, so the active row can be out of sight when the tile is clicked. Rename needs nothing extra, since focusing its field already scrolls to it.

### Row hover
- Hovering anywhere on a workflow row, including the star, Get update and Delete, fills the whole row with `--color-hover` at a 6px radius.
- The active workflow's name keeps its accent fill and text color on hover. Today hover replaces the fill, because `.theme-option:not(:disabled):hover` is more specific than `.theme-option.selected`.
- A newly created row keeps its accent outline and tint.
- Rows in Published Workflows, the published lanes list (headed "Swimlane Store" in the app) and both kinds of version history highlight the same way.
- Disabled tiles don't react to hover. Focus outlines don't change.

## Implementation
1. `src/components/WorkflowsSettings.vue`
   - Remove the row's History and Rename buttons. Add two `image-dropzone create-tile` buttons after Clone, calling `toggleHistory(active)` and `startRename(active)`.
   - Close history when `active.id` changes.
   - After `loadHistory` fills the list, wait for `nextTick`, then call `scrollIntoView({ block: 'nearest' })` on the history row. Do this only when the list was just opened, not when a republish reloads it.
   - `startRename` no longer needs `draftAction.value = null`: the tile is hidden while a draft is open.
2. `src/styles/board.css`
   - `.workflow-actions`: `grid-template-columns: repeat(auto-fit, minmax(88px, 1fr))` gives five columns at the default width and wraps below it. Set the tiles' `padding-inline` to 4px so "Republish" fits.
   - `.create-tile[aria-expanded='true']`: accent border, `--color-text` label, `--color-hover` fill.
   - `.workflow-row`: 6px radius, `2px 4px` padding, `--color-hover` on hover.
   - `--color-hover` is semi-transparent, so the name button's own hover must be transparent inside a workflow row or it shows darker than the rest. Exclude `.selected` and `.new-workflow`, and keep the accent fill on a hovered `.selected`. Scope this to `.workflows-list`: `.theme-option` is shared with the theme picker and context menus.
   - Use `.workflows-list .theme-option.selected:is(.new-workflow, :hover)` for that accent fill. It also covers switching to a workflow you just created, which today puts white text on the pale "new" tint.
3. `src/styles/panels.css`, `.swimlane-store-row`: 6px radius, `--color-hover` on hover, and `4px 8px` padding (`4px 0` today) so text doesn't touch the highlight's edge. This one class covers all the published and history lists.
4. `feature-map.md`: update the History, Rename and Publish-tile text in the workflows section, and mention row hover. No ticket numbers in that file.

No store, database or IPC changes.

## Tests
- `WorkflowsSettings.test.ts`: the rename tests already use the active workflow and find the button by label, so they should pass unchanged. Add one test with two published workflows: only the active one has Rename and History buttons, each acts on it, and switching workflow closes History.
- `WorkflowStoreSection.test.ts`, "disables History until a workflow is published": it expects a History button for both workflows at once. Render it once per active workflow instead.
- `bun run test` and `bun run typecheck` pass.
- Check hover, wrapping and scrolling in the running app on an isolated database copy. Unit tests have no layout.

## Acceptance criteria
- [ ] No workflow row has a Rename or History button. Get update and Delete are still there
- [ ] Five tiles in the order above, on one row at the default panel width, with no clipped labels, including "Republish"
- [ ] At the 480px minimum the tiles wrap without clipping or sideways scrolling
- [ ] Rename and History act on the active workflow, with labels that name it
- [ ] History is disabled with today's tooltip when the active workflow was never published
- [ ] Switching workflow closes an open History list
- [ ] With enough workflows to scroll, Rename and History both bring the active row's field or list into view
- [ ] Tiles hide while a Create/Clone name is being entered, and return after
- [ ] A hovered workflow row is one even highlight, star and buttons included
- [ ] The active name keeps its accent fill and readable text on hover, in light and dark themes
- [ ] Published workflow, published lane and version history rows highlight on hover
- [ ] Disabled tiles show no hover change, and focus outlines are unchanged
- [ ] Theme picker and context menus look the same as before

## Out of scope
- Changing what Rename, History, Publish, Clone, Get update or Delete do
- Moving Get update or Delete
- Renaming the "Swimlane Store" heading
- Restyling other settings pages

## Design
Mock: `Design/t322-workflow-settings-updates.html`, on the app's real CSS. Its "NEW CSS" block is the proposed change. On the ticket, "Design 1" is the Stitch concept and "Design 2" is this mock. Where they differ, follow Design 2: Stitch invented some details, such as bordered buttons, "18 tickets" and a Delete button on Development Workflow.

- **Tiles:** 92px wide each at 688px, with today's label size and 72px height. "Republish" fits. They wrap to 4 + 1 at 640px and 3 + 2 at 480px, with no clipping or sideways scrolling
- **History tile while open:** accent border, `--color-text` label and `--color-hover` fill, so it reads as pressed
- **Active row on hover:** the name keeps its accent fill, and the highlight shows behind the star and Delete
- **Row padding:** `2px 4px`, so the highlight frames the star and buttons instead of ending flush with them
- **Published and version rows:** `4px 8px` padding. Their text moves in 8px, in line with the highlight
- **Motion:** none added

Checked in the repo's Electron with mock markup, not the running app: tile widths at 688, 640, 600, 560 and 480px, and real mouse hover over the star and name of every row in light and dark. Not checked: high-contrast themes, focus outlines, and scrolling History into view.

### Watch for
- Opening History grows the list and pushes the tiles down: 146px for three versions. At the default 520px panel height the History tile can end up partly below the fold. It keeps keyboard focus, so Enter or Space still closes it

### Already in the app, not part of this ticket
- In Solarized Light the tile borders are invisible until hover, because `--color-border` and the settings background are the same color
- `--color-hover` is faint on the settings background in both Solarized themes. The ticket asks for this token
- The active workflow's ticket count is muted text on the accent fill and hard to read

## Branch / worktree
- Branch: `t322-workflow-settings-updates`
- Worktree: `/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t322`

## Open questions
None
