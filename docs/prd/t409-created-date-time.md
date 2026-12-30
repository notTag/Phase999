# PRD — Ticket #409: Created date shows time with seconds

## What
The ticket modal's footer shows "Created" with date and time to the second, in the same format as "Updated" beside it.

## Who it's for
Anyone reading a ticket on the board or in the graph side panel.

## Problem it solves
"Created" is a date only, so you can't tell when in the day a ticket was made, or which of two same-day tickets came first.

## How it works
- R1: Created uses `formatDateTime`, so it follows the user's locale and time zone. US example: `Created 12/29/2026, 10:10:14 AM · Updated 12/30/2026, 12:59:53 AM`
- R2: Existing tickets show their real creation time. `created_at` already holds a full timestamp, so there is no schema change or backfill
- R3: A ticket with no Updated still shows only Created, with no trailing ` ·`
- R4: The text wraps without overlapping or pushing out the footer buttons, including while an agent runs (Kill button and status showing)

## Implementation
- `src/components/board/TicketModal.vue`: call `formatDateTime(ticket.createdAt)` and drop the unused `formatDate` import
- Keep `formatDate` itself: other views use it for short dates
- `.ticket-timestamps` in `src/styles/ticket-modal.css` already lets the text wrap between and inside Created and Updated. Change the CSS only if the width check fails

## Testing
- `TicketModal.test.ts`: assert the Created text equals `formatDateTime(createdAt)`, not a hard-coded US string. The current `/^Created .+/` checks pass with or without the time
- By eye: the modal at its default width and its narrowest, and the graph side panel at its 280px minimum (`GRAPH_PANEL_MIN_PX`)

## Out of scope
- Dates in the workflow store, swimlane store and dashboard
- Created date on board cards
