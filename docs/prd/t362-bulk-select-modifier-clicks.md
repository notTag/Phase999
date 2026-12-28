# PRD — Ticket #362: select many tickets with Shift-click and Command-click

## What we're building
Finder-style modifier clicks on board cards: Shift-click selects a range in a lane, Command-click adds or removes one ticket. They fill the same selection as the card checkboxes.

## Who it's for
Anyone moving, running or acting on several tickets at once from the board.

## Problem
Tickets can only be picked one at a time, with a 16px checkbox on each card. Picking ten takes ten precise clicks, and a near miss opens the ticket.

## How it should work
The **anchor** is the last card picked by Command-click, Shift-click with no usable anchor, or its checkbox.

| Action | Selection | Anchor | Opens ticket |
|---|---|---|---|
| Click a card | Unchanged | Unchanged | Yes, as today |
| Command-click a card | Toggles that card, keeps the rest | That card, even when it was unchecked | No |
| Shift-click, anchor visible in the same lane | Adds every ticket from anchor to clicked card, inclusive, either direction | Unchanged, so another Shift-click measures from the same card | No |
| Shift-click, no anchor, or anchor in another lane or filtered out | Adds the clicked card | That card | No |
| Command-Shift-click | Same as Shift-click | Same as Shift-click | No |
| Click a checkbox | Toggles that card, as today | That card | No |
| Shift-click a checkbox | Same as Shift-clicking the card | Same as Shift-clicking the card | No |
| Control-click or right-click | Unchanged | Unchanged | No, opens the ticket menu |
| Click the pull request link, any modifier | Unchanged | Unchanged | No, the link acts as today |

- A range only adds. It never unchecks a ticket, so Shift-clicking closer to the anchor does not shrink the selection (Finder does shrink it).
- Range order is the lane's shown order at the moment of the click, including cards that are scrolled out and not rendered.
- Modifier clicks never highlight text on the page.
- Switching project clears the anchor along with the selection.

## Technical direction
1. **One pure function** for the range: lane ticket ids, anchor id, clicked id in; ids to add out. If either end is missing from the lane, return just the clicked id. That covers no anchor, another lane, filtered out, moved and deleted anchors with no extra bookkeeping.
2. **Anchor lives in `BoardView.vue`** beside `selectedTicketIds`. Clear it in the same `projectPath` watcher. Feed the function `ticketsInLane(ticket.laneId)`, never DOM order.
3. **`TicketCard.vue` tells the board whether Shift was held.** Its card click handler picks open, toggle or range; `BoardLanes.vue` passes the event through.
4. Bulk drag, the ticket menu and Auto Run read `selectedTicketIds` already. No change there.
5. Update the "Select checkbox" entry in `feature-map.md`.

### Watch out for
- **Checkbox out of step with the selection.** Shift-clicking an already checked checkbox makes the browser uncheck it while the ticket stays selected. `selected` did not change, so Vue will not redraw the box. Set the box back to `selected` after the update, and test it.
- **Stopping text highlight.** Browsers extend a highlight on Shift-mousedown, before `click`. Calling `preventDefault` on every mousedown would also stop card dragging, so limit whatever is used to modifier clicks and check that dragging still works.
- **Control-click.** Confirm in the running app that it only opens the menu.

## Decisions
- **Command, not Control** (user, 2026-12-28). Control-click is the Mac's right-click.
- **Ranges stay in one lane and add to the selection** (agent defaults from the Idea lane).
- **Shift-click keeps the anchor** (PRD agent), as macOS does, so a range can be redone from the same start.
- **Command-Shift-click acts as Shift-click** (PRD agent). It needs no extra rule.

## Design
Needed. It adds new click interactions to the board cards. Design should settle whether checked cards need a stronger look than the checkbox alone, and whether the shortcuts are hinted anywhere (such as the checkbox tooltip).

## Out of scope
- Keyboard-only selection (Shift+arrows, Command+A, Escape to clear)
- Dragging a box around cards
- Ranges across lanes
- A Control-click equivalent for Windows or Linux
- Keeping the selection after leaving the board

## Acceptance criteria
- [ ] Every row of the behaviour table holds
- [ ] A range works upwards and downwards, and includes unrendered cards in a lane of more than 50 tickets
- [ ] Tickets hidden by a filter are never added by a range
- [ ] After Shift-clicking a checked checkbox, the box still shows checked
- [ ] No modifier click highlights text, and cards still drag, alone and in bulk
- [ ] Bulk drag, the ticket menu and Auto Run act on a selection made this way
- [ ] Switching project clears the selection and the anchor

## Testing
- Unit tests for the range function: both directions, same card, no anchor, anchor missing from the lane
- Component tests for the card: which event each click sends, and the checked checkbox case
- Manual check in the running app for text highlight, dragging and Control-click. Include #362 in the test window's title, and close it afterwards

## Branch
`t362-bulk-select-keyboard`, worktree `.worktrees/t362`
