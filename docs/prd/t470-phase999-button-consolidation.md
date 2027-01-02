# PRD — Ticket #470: Phase999 button consolidation

Branch `t470-phase999-button-consolidation`, worktree `.worktrees/t470`. The ticket's acceptance criteria stand. This PRD adds the exact behaviour, the cases and the plan.

## What we're building
Smaller headers on the board (Ticket Dashboard) and the projects list (Project Dashboard):
- One **+** button with a menu replaces the separate add buttons
- **⚙** replaces "⚙ Settings", and **Active Sessions** replaces "Open Tab"
- One workflow control on the board instead of two: the name in the filter row becomes the drop down
- **Dirs** opens a modal instead of a section that pushes the page down

## Who it's for
Anyone using Phase999, most of all in narrow windows, where the headers fold into ⋯.

## Problem
Both headers are crowded. Related actions sit in separate buttons, icons carry text they don't need, and the board shows the active workflow twice.

## How it should work

### Headers
| Board, right side | Projects list |
|---|---|
| **+** (where "+ Ticket" is), Questions, >_ Active Sessions, ⇣ Pull issues, Support, ⚙, ⋯ | **+** (first after the offline badge), Open In, Theme, >_ Active Sessions, Dirs, Support, scan progress and Cancel, Scan, ⚙, ⋯ |

- **+**, **Questions**, **Scan** and **⚙** never fold into ⋯. The rest folds as today
- **+**: tooltip and accessible name "Create" on the board, "Add" on the projects list
- **⚙**: tooltip and accessible name "Settings"
- **Scan** gets the `secondary` style. Its text, tooltip and disabled state stay

### + menu
| Screen | Item | Does | Disabled |
|---|---|---|---|
| Board | Create Ticket | What "+ Ticket" does | Never |
| Board | Create Lane | What "+ Swim lane" does | Workflow locked, with `activeWorkflowLockedReason` as the reason |
| Projects | Create Project | What "+ New project" does | `newProjectBlockedReason`: "Scanning…" or "Add a scan directory first" |
| Projects | Add Project Path ⓘ | What "Add" does | While scanning: "Scanning…" |

- Info text: "Pick a folder on your Mac. Phase999 scans it and lists every git project inside."
- Opening it puts focus on the first enabled item. ↑ and ↓ move between enabled items. Tab also reaches ⓘ, and tabbing out closes the menu
- Escape closes it and returns focus to **+**. A choice closes it, returns focus to **+**, then runs the action, so a modal that takes focus still gets it
- **+** itself is never disabled, so the reasons can always be read

### Workflow drop down (board filter row)
- Shows the name and a down caret in a bordered button, at the left where the name is now
- Lists the workflows with the default star and the active one checked, then **Clone workflow**, then **Manage workflows**, which opens Settings → Workflows
- Accessible name "Workflow: <name>". The tooltip starts with the full name, as a long name is cut at 12rem
- Same closing and focus rules as the + menu. In the clone field, Escape closes the whole menu, as today

### Active Sessions
- Button text, and the title of the window: "Active Sessions", or "Active Sessions: <lane>" from a lane
- The lane's `>_` button becomes "Active sessions in <lane>" for screen readers. Its tooltip stays
- Only text changes. Component names, events and behaviour stay

### Dirs modal
- Title "Scan directories", built on the Active Sessions window: 560px, × at the top right
- Content in today's order: directories with their ×, the typed path form (web build), Archived projects with Restore
- While a scan runs, it shows the scan progress and **Cancel**, as the first-launch window does. The header's own are behind the modal and can't be clicked
- Closes with ×, Escape and a click outside. Focus returns to **Dirs**, or to **⋯** when the header is folded

## Cases

| Case | Result |
|---|---|
| Escape with a board menu open | Closes only the menu. **The board stays open**: an Escape nobody claims goes back to the projects list |
| Escape on the projects list with a menu open | Closes only the menu. An expanded card and the Settings panel stay open |
| Escape while ⓘ shows its text by keyboard focus | First closes the text, the next one closes the menu |
| Click on ⓘ | Shows the text. The menu stays open and no folder dialog opens |
| ⓘ while Add Project Path is disabled | Still works |
| Both project items disabled (scanning) | Menu opens, focus stays on **+**, Escape still closes it |
| Scan starts, or the workflow gets locked, while the menu is open | The item becomes disabled in place. Escape still closes the menu, even if the focused item was the one disabled |
| Enter held down on **+** or the workflow button | Opens the menu once. It must not run the first item |
| Click on **+** while its menu is open | Closes it |
| Opening another menu or a modal | The first menu closes |
| Folder dialog cancelled | Nothing is added or scanned, as today |
| Board with no lanes, or graph or queue view | **+** works as the old buttons did there |
| Workflow locked | Switching, Clone and Manage still work |
| Only one workflow | The menu still opens, with that one, Clone and Manage |
| Agents running | Switching stays allowed, as today |
| Another project's board opens while the workflow menu is open | The menu closes and its clone draft is dropped |
| Workflow menu at the left window edge, narrow window | Opens to the right, fully visible, and scrolls when long |
| Filter row wraps | The workflow button stays first and keeps the height of its neighbours |
| Dirs with no directories | "No scan directories selected.", and Archived projects if there are any |
| × on a directory | Confirmation on top of the modal. Escape, Cancel or a click outside closes only the confirmation, and focus returns to that × |
| Directory deleted | Modal stays open. Focus goes to the next directory's ×, or to the modal's × if none is left |
| Remove, typed path or Restore fails | The error banner shows above the modal. Banners are at z-index 300, modals at 200 |
| Click on a banner over the modal | Doesn't close the modal |
| Last archived project restored | Focus goes to the modal's ×, not to Dirs behind it |
| Modal closed during a Restore | Restore goes on. Its end doesn't move focus |
| Arrow keys with the modal open | Don't move between project cards |
| Settings panel open behind or above the Dirs modal | The first Escape closes the confirmation, then the modal, then the panel |
| Header folded, Dirs picked from ⋯ | ⋯ closes, modal opens, focus returns to ⋯ on close |
| Header folds or unfolds while the modal is open | Focus goes to whichever of Dirs or ⋯ is visible at close |
| Web build, or a platform without terminal tabs | Active Sessions stays hidden, as Open Tab is today |

## Execution plan

1. **Shared menu behaviour (new composable, such as `src/components/useDropdownMenu.ts`)**
   - Used by the + menu and `WorkflowPicker.vue`: open, close, outside `pointerdown`, tabbing out, ↑ ↓, Escape, focus back to the trigger. Reuse `focusNeighbourItem` and `ignoreHeldKey`
   - Listen for Escape on `document` only while open, and call `stopPropagation`. `handleBoardKeydown` and `handleDashboardKeydown` listen on `window` and don't check `defaultPrevented`, so without this an Escape in the workflow menu leaves the board. `InfoTip` listens on `window` in the capture phase and still goes first
   - Use `ignoreHeldKey` on the trigger **and** the items: focus moves to the first item on open, so a held Enter would press it
2. **+ menu (new `src/components/AddMenu.vue`)**
   - Trigger and a `.filter-popover` with a slot for the items. Mark it as a plain group of buttons, not `role="menu"`, because ⓘ is not a menu item
   - `InfoTip` sits next to the item, never inside it
   - `.titlebar-actions button` sets a 58px minimum width. **+** and **⚙** need a narrow one like `.titlebar-overflow > button`, and ⓘ must not inherit it
3. **Board header (`BoardTitlebar.vue`)**: + menu with `newTicket` and `newLane`, `lockedControl` on Create Lane, no workflow picker, new labels
4. **Filter row (`BoardFilters.vue`, `WorkflowPicker.vue`)**
   - Put `WorkflowPicker` where `.workflow-label` is. It emits `manage`, which the row passes on as `openWorkflows`
   - Close it when `projectPath` changes
   - Draw the caret as an SVG: `.filter-trigger span` adds a ":" after every span
   - Align the menu left. Delete the `.workflow-label` styles and the `.titlebar.is-collapsed .workflow-picker` rule
5. **Dirs modal (new `src/components/ScanDirectoriesModal.vue`)**
   - Move the section, its confirmation, the typed path and the Restore code out of `DashboardView.vue`
   - Give `OpenTabDialog.vue` a title of its own instead of building it from `laneName`, and a way to focus its ×. Progress and Cancel go in the `notice` slot
   - Expose `closeConfirmOnEscape`, like `DashboardOpenTabModal`. The confirmation takes focus on **Cancel**
   - `focusAfterRestore` falls back to the modal's ×, and does nothing once the modal is closed
6. **Projects header (`DashboardView.vue`)**
   - + menu, labels, Scan style. In `handleDashboardKeydown`, treat the Dirs modal like the Active Sessions one, before the arrow keys
   - Keep `ignoreHeldKey` on Dirs and ⋯: closing with Enter on × puts focus there
7. **Renames**: `OpenTabDialog` titles and the lane button's label
8. **Docs**: `feature-map.md` (narrow windows bullet, 2.1, 2.1a, 2.2, board header, 3.1a, filter row, 3.4, Settings panel, every "Open Tab" and "⚙ Settings"), `README.md` (Dirs panel), `Design/DESIGN.md` and `Design/README.md` (Dirs panel, Open Tab, labeled drop down)

## Tests
- + menu: opens, runs each action once, closes after a choice, on Escape and on a click outside, focus back on **+**, disabled items with their reason, ⓘ doesn't run the action, held Enter runs nothing
- `BoardView.test.ts`: Escape with the workflow menu or + menu open doesn't call `router.push`. Needs the real `WorkflowPicker`, which that file stubs
- `WorkflowPicker.test.ts`: existing cases in the new place, Manage workflows, focus back on the button
- `DashboardView.test.ts`: the #358 cases inside the modal, with × as the last focus target. Escape order confirmation → modal → Settings. Progress and Cancel in the modal
- `OpenTabModal.test.ts`, `BoardView.test.ts`, `DashboardView.test.ts`: new names
- In the running app, in a test window named for #470 and closed afterwards, on a scratch database: both headers at 960px, at the fold point and wide; menus at the window edges; a light and a dark theme; Settings → Metrics still works from the projects list (#433)

## Decisions
- No change of behaviour behind the buttons (from the ticket)
- **+** has a different name per screen because the projects one also adds an existing folder
- **+** is first on the projects list, as creating is the main action, and it stays out of the group that folds
- The drop down shows the name without a "Workflow:" prefix, as the ticket calls it the "workflow name drop down". Screen readers still get the prefix
- "Manage workflows" is the entry that opens Settings → Workflows. Design may reword it
- The lane button's screen reader label follows the rename, so it matches the window it opens
- Progress and Cancel are repeated in the Dirs modal, or a Restore couldn't be cancelled from where it was started
- No "add" button in the Dirs modal: the ticket puts adding in **+**, and asks the modal only for what the section has
- Settings → Appearance has an "Active session" choice (#466). Different thing, similar name. It stays, as the ticket sets the new button's name
- Split: not needed, 2 points
- In Development agent: `AddMenu.vue` takes a list of items instead of a slot, so both headers share the disabled reason, the ⓘ and the closing rules
- In Development agent: the Dirs confirmation reuses `ConfirmDeleteModal.vue`, which already focuses **Cancel**
- In Development agent: the scan progress text moved to `ScanProgress.vue`, as the header, the first-launch window and the Dirs modal all show it
- In Development agent: `scripts/scale-test.mjs` clicked "+ Ticket" by its text, so it now opens **+** and picks Create Ticket. Its ticket creation time includes that extra click, so it isn't comparable with older reports to the millisecond

## Out of scope
The ticket's list, plus:
- Escape and focus in the Open In and Theme pickers
- Where focus goes after the New ticket, New swim lane and New project modals close
- Renaming files, components or events that say "OpenTab"

## Design
Done. Mock: `Design/t470-button-consolidation.html`, 13 frames on the app's real CSS, attached to the ticket as "Design 1". Its "NEW CSS" block is ready to move into `base.css`, `board.css` and `modal.css`. Where this section differs from the rest of the PRD, this section wins.

### Headers
- Order and wording as in the tables above. "Manage workflows" and the info text stay as written
- **+** and **⚙**: 36 × 28px, like ⋯, glyph at 1.25rem. While its menu is open, **+** has an accent border and the hover fill
- With "VS Code", "Solarized Light" and a short project name, the projects header needs about 1,000px and the board header about 1,170px before they fold (measured in the mock)

### + menu
- Opens under **+**, right edges aligned, at least 200px wide. Rows are 34px high, text only
- **A disabled item shows its reason as a line of text under it**, as well as in the tooltip: a disabled button takes no focus, so its tooltip can't be read by keyboard. The line sits outside the faded button, in full text color, and the button points to it with `aria-describedby`
- ⓘ is a 28px target at the right of its row, and is never faded
- Keyboard focus: a 2px accent line inside the row

### Workflow button
- Bordered like "All swim lanes" and at least 40px high. Name in bold, cut at 12rem, then a 12px chevron
- Open: accent border and hover fill, **not** the filled accent of today's picker (`active`). In this row a filled button means "filtering"
- The menu opens to the right, 220 to 320px wide, and long names wrap. Order: workflows, divider, Clone workflow, Manage workflows. The clone field takes the place of its own row, so Manage workflows stays

### Dirs modal
- Title "Scan directories", × at the top right, no footer
- One directory per line instead of side by side. Its × is at the left, like Restore, and grows from 16 to 28px
- "Archived projects" becomes an `h3` under the modal's `h2`
- The modal scrolls as one. The archived list loses its own 340px scroll box, which would be a scroll inside a scroll
- During a scan, a bordered row under the title holds the progress and **Cancel**. It doesn't scroll away
- The confirmation is today's, on top, with focus on **Cancel**

### Known limits
- In windows narrower than about 1,300px an error banner covers the modal's ×. Escape and a click outside still close the modal, and the banner has its own ×. Active Sessions behaves the same today
- Muted text and borders have low contrast in Solarized Light, as everywhere in the app (#464)

### Checked
- In the mock: Solarized Light, Solarized Dark and High Contrast Dark, at 1280 and 960px
- Not checked: the running app, real folding, keyboard and focus. Development checks these
- Stitch timed out and made no screen, so there is none for this ticket

## Open questions
None.
