# #320 — Every workflow has a unique id

## What
Every workflow gets a permanent 8-digit number. Settings → Workflows shows it straight after the name, in the theme's muted color: `myFlow#08923482`.

## Who
Anyone running several workflows, on one board or across boards, who needs to say exactly which one they mean.

## Problem
Workflow names are only unique within a board, and nearly every board has a "Development Workflow". The stored id doesn't help: it is a long UUID, or the word `default` on every board.

## How it should work
1. The number is 8 random digits, leading zeros kept, unique across every workflow in the database.
2. In the Settings → Workflows list, `#` and the number follow the name with no space. The New pill, ticket count and ✓ come after it.
3. The number uses `--color-text-muted`, except on the active row, where it uses the row's own text color. The name keeps its color.
4. The number never changes: not on rename, switch, publish, restore or Get update.
5. Create, Clone, Add from store and Copy to board each make a workflow with its own new number.
6. It shows only in that list. The board titlebar, workflow picker, tickets, move dialogs, tooltips, notices, store lists and history show the name alone.
7. The rename field holds the name alone, and name checks ignore the number.

## Boards with no stored workflow
A board that has never created, switched or renamed a workflow has no `workflows` row; the app makes up "Development Workflow" on screen. In the live database that is 55 of 60 projects, and 49 of those have no stored lanes either.

**Do not add rows for these at launch.** `readBoards` creates a board entry for any project with a workflow row, and `getBoard` only falls back to the default lanes when there is no entry. A project without stored lanes would open as an empty board.

Instead, store the row the first time Settings → Workflows opens on that board. `writeWorkflow` saves the board's lanes first, so the default lanes are kept. This also covers projects added later.

This replaces the ticket's "gets a number on first launch after upgrade" for these boards. Users see no difference, because that list is the only place the number appears. Workflows that already have a row are numbered at launch.

## Implementation
1. `electron/storage/schema.ts`
	- Add `display_number TEXT` to `workflows`, in both the `CREATE TABLE` and `ADDED_COLUMNS`
	- Put the unique index in its own SQL constant, run after `addMissingColumns()`, the way `CLOSED_AT_TRIGGERS_SQL` is. Inside `SCHEMA_SQL` it would run before an upgraded database has the column, and the app would fail to start
2. `electron/storage/stateRepository.ts`
	- One helper returns an unused number: `randomInt(100_000_000)` from `node:crypto`, padded to 8 digits, drawn again while a row already has it
	- `insertWorkflowRow` sets the number. Every new workflow goes through it
	- At startup, after `addMissingColumns()`, number every row where `display_number IS NULL`. Run it on every launch, like `backfillWorkflowVersions`, so rows written by an older app version are caught too. No `SCHEMA_VERSION` bump needed
	- `workflowSummaries` selects it and returns `displayNumber`
	- New public method that runs `ensureActiveWorkflow` in a transaction and returns the state
3. IPC: `workflow:ensure`, wired like `workflow:setDefault` (handler, preload, API type, `projectsApiMock.ts`), with a store action that uses `writeWorkflow`
4. `src/shared/board.ts`: `displayNumber?: string` on `WorkflowSummary`. It is optional because the made-up default has none
5. `src/components/WorkflowsSettings.vue`
	- On mount, call the store action when `board.workflows` is empty
	- Render the number in its own span inside `.theme-name`, only when there is one. Keep `{{ workflow.name }}` and the span on the same line: Vue turns a line break there into a visible space
6. `src/styles/board.css`: the rules marked "Proposed CSS" in `Design/t320-workflow-unique-id.html`
7. `feature-map.md`: describe the number in the workflows section. No ticket numbers in that file

## Tests
- `stateRepository.test.ts`
	- Created, cloned, store-added and built-in workflows each get a different number matching `/^\d{8}$/`
	- Rename and reopen keep the number
	- A database without the column opens, and its rows get numbers
	- A collision draws again (mock `randomInt`)
	- Launching with a project that has no lanes adds no workflow row
- `WorkflowsSettings.test.ts`
	- The row reads exactly `dev flow#08923482`, and the rename input holds `dev flow`
	- Mounting with no stored workflows calls the store action once; with stored ones it doesn't
- `bun run test` and `bun run typecheck` pass
- In the running app, on an isolated database copy: open Settings → Workflows on a project that was never opened, and confirm its default lanes are still there

## Acceptance criteria
- [ ] Each row in Settings → Workflows reads `<name>#<8 digits>` with no space
- [ ] The number uses the theme's muted color, and the row's own text color on the highlighted active row, in light and dark themes
- [ ] Long names wrap and the number never breaks across lines
- [ ] The number appears nowhere else in the app
- [ ] After upgrade, workflows that already have a row have a number at launch
- [ ] A board with no stored workflow shows its number when Settings → Workflows opens, and keeps its lanes and tickets
- [ ] No two workflows in the database share a number; a collision draws again
- [ ] Rename, switch, publish, restore, Get update and app restart keep the number
- [ ] Clone, Add from store and Copy to board give the copy its own number
- [ ] The rename input shows only the name

## Out of scope
- Searching or selecting by number, or a copy button
- Numbers for lanes, store entries or versions
- Changing `workflows.id`

## Design
Design 1: `Design/t320-workflow-unique-id.html`, attached to the ticket as "Design 1". It uses the app's real CSS, and its `<style>` block marks the proposed CSS.

- **Normal rows:** `<span class="workflow-number">` inside `.theme-name`, same size and weight as the name, `--color-text-muted`.
- **Active row:** the number uses the row's own text color (`color: inherit`), not dimmed. Muted on accent measures 1.02:1 to 2.29:1 across the 17 themes. White on accent is already only 2.72:1 in solarized-light, so dimming would make it worse.
- **Long names wrap, never truncate.** `.workflows-list .theme-name` gets `min-width: 0` and `overflow-wrap: anywhere`; the number gets `white-space: nowrap`, so it always stays whole. Checked at the default 688px panel and the 480px minimum, including a name with no spaces.
- **No tooltip, copy button, placeholder or animation.** On a board with no stored workflow the number appears once the row is stored.

Stitch (project 11619235795664756494, screen `a15e208f166948a19c6c5ed7d24f8763`) redrew the panel with controls the app doesn't have, so it isn't the reference.

## Overlap
#322 (`t322-workflow-settings-updates`) also changes the workflow rows in `WorkflowsSettings.vue`, `board.css` and `feature-map.md`. Whichever merges second will need to resolve small conflicts.

## Branch / worktree
- Branch: `t320-every-workflow-should`
- Worktree: `/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t320`

## Open questions
None
