# PRD — Ticket #365: swimlane modal footer with Delete, Cancel and Done

## What we're building
A sticky footer for the swimlane modal (lane ⚙): a red trashcan at the far left, Cancel and Done at the far right. Cancel is new and undoes the lane edits. The ticket modal's footer buttons get the same bordered look.

## Who it's for
Anyone configuring lanes or editing tickets on the board.

## Problem
- Lane edits save as you make them, and there is no way to back out.
- Delete lane sits next to everyday actions in a crowded header, and looks and sits differently from delete in the ticket modal.
- Cancel and Done in the ticket modal have no border and share the modal's fill, so they don't read as buttons.

This reverses part of #317, which moved every lane action into the header.

## How it should work

### Swimlane modal layout

| Place | Content |
|---|---|
| Header | "Swim lane", Full auto, fields menu, Expand, Publish, Get update, status line. Behaviour unchanged |
| Footer, far left | Trashcan |
| Footer, far right | Cancel, then Done |

- The footer stays at the modal's bottom edge while settings scroll. It is opaque, also when the modal is translucent.
- Tabbing forward or back never leaves the focused field behind the header or footer.
- The fields menu opens above the footer, never behind it.
- The No status lane shows Cancel and Done, no trashcan. Its hint stays in the header.

### Buttons
- Cancel and Done: bordered secondary, 1px border, accent border on hover. Neither is filled.
- Trashcan: same icon, size, red outline and hover as the ticket modal's. The tooltip keeps "Delete <lane> — its tickets move to No status" and the accessible name is "Delete <lane>".
- On a locked workflow the trashcan is disabled and its tooltip is the lock reason. Cancel and Done still work.
- Delete opens the same confirm as today.
- Ticket modal: the same border goes on every text button in the footer's right group, so Resume matches Done. Kill agent keeps its red text and gets its red border. Order and position do not change.

### Closing the swimlane modal

| Action | Saved edits | Text still being typed |
|---|---|---|
| Cancel | Each edited field goes back to its value before its first edit | Dropped |
| Done, Escape, backdrop click | Kept | As today |
| Previous / next lane | Kept. Cancel then covers only the lane now open | Saved, as today |
| Cancel with no edits | Closes, writes nothing | - |
| Cancel on a locked workflow | Closes, writes nothing | Dropped |

- Only fields edited in this modal are restored. A change made elsewhere to a field the user did not touch survives.
- After a successful Get update or a workflow switch, Cancel covers only later edits.
- Cancel does not undo: Publish, Get update, the app default prompt, global rules, which settings are shown, or a machine's remote repo path. These reach beyond the lane.
- Moving a rule between global and lane-only (globe button) also stays. Cancel then takes that prompt back only to just after the move, so the rule is neither lost nor doubled.
- Known limits: an edit made while Get update is still running can't be undone, and Cancel puts "Counts as closed" back but not the tickets' original closing dates, which the box already resets today.
- A global rule typed in the Rules view still saves on Cancel, because global rules belong to every lane.
- After Save as app default, Cancel gives the lane back its own earlier prompt. The new app default stays.

## Technical direction
1. **Undo.** Follow `valuesBeforeEdit` / `cancelTicketEdits` in `TicketModal.vue`: a map of field to value before its first edit, filled at edit time. Restore through `editLane`, which uses the same save queue as the edits and refuses to write when locked.
2. **Record every write route in `LaneSettingsModal.vue`:**
   - `editLane` calls: wrap once in the modal, so every template and script caller records.
   - `saveHeldEdit` / `commitHeldEdits`: record the keys of `held.patch`. The orchestrator patch writes two fields, `currentAgentOrchestratorPrompt` and `orchestratorPrompt`.
   - `stepOrchestratorPoll`: record both `orchestratorPollMinutes` and `orchestratorPollActive`, because the step decides later which one it writes.
   - `followAppOrchestratorPrompt`: record before the first `await`. In `saveOrchestratorPromptAsAppDefault`, skip the follow-up write if Cancel was clicked meanwhile, or it lands after the restore.
3. **Clear the map** in the `shownLaneKey` watcher, after `commitHeldEdits()`. By then `props.lane` is already the new lane, so a commit from there must not record its values. Clear it too after a successful Get update.
4. **Cancel order:** delete held edits, emit `close`, then restore. `onBeforeUnmount(commitHeldEdits)` then finds nothing. A mouse click blurs the field first, which saves and records it, so the restore covers it.
5. **Trashcan.** Use `src/components/icons/TrashIcon.vue` in both modals. The ticket modal's inline SVG is the same can with square corners, so replacing it keeps the two identical.
6. **CSS** (`src/styles/ticket-modal.css`):
   - Give the footer its own class. The new-lane dialog (`BoardView.vue:938`) also uses `.lane-modal`, so `.lane-modal > .modal-actions` could restyle it.
   - `.modal` has 24px padding: use `bottom: -24px` and negative margins, as the header does. Override `.modal-actions`' 18px top margin.
   - Add `scroll-padding-bottom`. Re-measure `scroll-padding-top` (212px, and 236px when locked), since the header loses two buttons.
   - The header has `z-index: 1` and its fields menu lives inside it. Keep the footer's z-index lower, or it covers the menu.
   - Share the trashcan's red rules instead of copying them. Drop the unused `.lane-delete` rule.
7. Leave out the header's button group on No status, where it would be empty.

## Design
Mock: `Design/t365-swimlane-modal-footer.html`, 10 states on the app's real CSS. Its `<style id="proposed">` block goes in `src/styles/ticket-modal.css`. Attached to the ticket as "Design 1". Made as an HTML mock, not in Stitch.

- **Markup:** `<div class="modal-actions lane-modal-footer">`, last child of the modal. Inside: the trashcan (`icon-button secondary ticket-delete`), then `<div class="ticket-modal-header-group is-actions">` with Cancel and Done, both `secondary`. These are the ticket modal's classes, so its red trashcan rules and 10px button padding apply as they are
- **Footer:** 77px tall, `--color-surface-raised` fill, 1px `--color-border` line on top, 24px from the buttons to the modal's edges, 8px between Cancel and Done. No z-index: the header's `z-index: 1` keeps the fields menu above it
- **Border rules:** the ticket header's two `button.secondary` rules are widened to both footers with `:is()`, not copied
- **Kill agent:** the shared rule would turn its red border grey, so it needs its own rule after it, for hover too. Remove `border-color` from `.modal-actions .kill-agent` in `modal.css`
- **Header:** with two buttons gone it fits one row at 560px (77px), two when an update is waiting (129px), up to 178px when locked with an error
- **Scroll padding:** top 166px (was 212), 186px when locked (was 236), bottom 85px
- **Footer focus:** `scroll-padding-bottom: 0` while focus is in the footer. Without it, tabbing between Cancel and Done scrolls the settings
- **Disabled trashcan:** the app's usual 0.55 opacity
- **Motion:** none added

Measured in headless Chrome with real Tab and Shift+Tab, at 420 to 1400px wide, locked and unlocked:
- Inputs, selects and section headings always land fully clear of the header and footer
- A prompt box can land partly behind the footer, because Chrome scrolls to its text cursor, not the whole box. At least its first line and the cursor stayed visible. This counts as meeting "never hidden"
- Tabbing from the footer back into the header scrolls the settings to the top. The header already sits inside its scroll padding today, so this is not new

Check in the running app: real hover, high-contrast themes, the Rules view, long store errors and workflow names that wrap in the header.

## Acceptance criteria
- [ ] Footer: trashcan far left, Cancel then Done far right, sticky and opaque
- [ ] No focused field hides behind the header or footer, at default, expanded and narrow widths, locked and unlocked
- [ ] The fields menu is not covered by the footer
- [ ] Trashcan matches the ticket modal's, has a tooltip and accessible name, opens the confirm, and is disabled with the lock reason when locked
- [ ] No status shows Cancel and Done only
- [ ] Cancel restores fields changed by each route in Technical direction 2, and drops typed text
- [ ] Cancel with no edits, or on a locked workflow, writes nothing
- [ ] Done, Escape and backdrop click keep edits
- [ ] Publish, Get update and the status line work as today, in the header
- [ ] Ticket modal footer buttons are bordered secondary with an accent border on hover
- [ ] `feature-map.md` 3.8 and 3.9 match. The 3.8 line placing the ticket trash icon in the header is already out of date; fix it too

## Tests
- `LaneSettingsModal.test.ts`: replace the "inside the header, with no footer" and "only Done" tests. Add: Cancel restores a select, a typed prompt, a poll step and a followed app default; Cancel drops uncommitted text; Cancel writes nothing when unedited or locked; stepping to another lane clears the undo.
- `TicketModal.test.ts`: button order and the "Done stays secondary" test keep passing.
- Sticky position, focus and hover need a check in the running app. jsdom has no layout.

## Out of scope
- Moving or restyling Publish, Get update, Full auto, the fields menu or Expand
- Moving the ticket modal's buttons, or making its footer sticky
- Other dialogs, including New ticket and the new-lane dialog

## Open questions
None

## Branch / worktree
- Branch: `t365-swimlane-modal-delete`
- Worktree: `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t365`
