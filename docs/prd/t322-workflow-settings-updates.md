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
   - `.workflow-actions`: `grid-template-columns: repeat(auto-fit, minmax(88px, 1fr))` gives five columns at the default width and wraps below it. Cut the tiles' side padding to about 4px so "Republish" fits.
   - `.workflow-row`: 6px radius, `--color-hover` on hover.
   - `--color-hover` is semi-transparent, so the name button's own hover must be transparent inside a workflow row or it shows darker than the rest. Exclude `.selected` and `.new-workflow`, and keep the accent fill on a hovered `.selected`. Scope this to `.workflows-list`: `.theme-option` is shared with the theme picker and context menus.
3. `src/styles/panels.css`, `.swimlane-store-row`: 6px radius, `--color-hover` on hover, and side padding (0 today) so text doesn't touch the highlight's edge. This one class covers all the published and history lists.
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

## For Design
- Tile padding and label size, so five fit at 688px. The 88px and 4px values above are calculated from the CSS, not measured in the app
- Whether the History tile should look different while its list is open
- How the active row looks on hover: accent name, with the highlight behind the star and Delete

## Branch / worktree
- Branch: `t322-workflow-settings-updates`
- Worktree: `/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t322`

## Open questions
None
