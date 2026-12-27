# PRD — #326 Ticket modal updates

Branch `t326-ticket-modal-updates` · worktree `.worktrees/t326`

## Verdicts
- PRD required: yes, light. Layout only, but it touches the sticky header, the shared footer styles and existing tests
- Next lane: Design. It changes UI layout (Next Lane rule 1)

## What we're building
A regrouped ticket modal header and footer. No new controls and no behaviour changes.

- Header left: `#N` · Expand · Clone · Ticket fields
- Header right: Full auto · ▶ Run · ↗ Go to tab
- Footer: Delete · Created/Updated · (space) · ■ Kill agent + status · Cancel · Done · ⏯ Resume
- The "Full auto is off: …" hint is gone

## Who it's for
The board owner, who opens tickets to read, edit and run them.

## Problem it solves
- The ticket number, which identifies the ticket, sits fifth in the header, behind the delete button
- Full auto affects what a run does but sits away from ▶ Run
- Delete is the first control in the header, next to everyday ones
- The off hint describes the default state at length; the timestamps take a row of their own

## How it should work
- Delete, Full auto, Run, Go to tab, Kill, Cancel, Done and Resume act exactly as today
- Full auto hidden in Ticket fields: the right group starts at ▶ Run
- Full auto on with a Next Lane: "Full auto is on: moves to <lane> when the checklist completes." Off: no hint element at all, not an empty paragraph
- Delete and the timestamps stay on the left whether or not Kill agent, its status or Resume is showing
- Never updated: the label shows only "Created <date>"
- Footer is one vertically centred row when it fits; in narrow widths (graph side panel, or Kill agent and Resume both present) it wraps without clipping or overlap
- Graph side panel uses the same layout, without Expand
- DOM order matches visual order, so Tab order does too

## Implementation pointers
- `src/components/board/TicketModal.vue`: header at 550–619, hint at 949–957, footer at 976–1002
- Hint: put `openTicketNextLaneId && openTicketIsFullAuto` on the `<p>` and drop both inner templates
- `src/styles/modal.css:45`: `.agent-run-status` has `margin-right: auto`, which would split Kill agent from Cancel. Remove it; the timestamps take the free space (see Design)
- `src/styles/ticket-modal.css:225-243`: Delete's border, destructive color and hover are scoped to `.ticket-modal-actions-header`, and `:147` zeroes icon-button padding in the header. Both must follow the button to the footer
- `src/styles/ticket-modal.css:217`: the eyebrow's `margin: 0 4px` indents `#N` now that it is first; align it with the title below
- `.modal-actions` is shared with other modals; scope new rules to the ticket modal
- `scripts/scale-test.mjs:219` finds the number through `.ticket-modal-header .eyebrow`; keep the number there

## Tests and docs to update
- `TicketModal.test.ts`: the two off-hint tests (383–394) should assert the hint is absent
- `TicketModal.test.ts`: header/footer placement tests (270–299) and the timestamps "last in the modal" test (327–335) assert the old layout
- `feature-map.md`: header, Delete, Timestamps, Expand and Clone entries (460–468), Full auto position (535), hint (547), Run controls and footer (548)

## Acceptance criteria
- `#N` is the first header item, left of Expand, Clone and Ticket fields
- Full auto sits directly left of ▶ Run in the right group and respects the `fullAuto` field setting
- Delete is in the footer only, leftmost, and still opens the delete confirm
- Created/Updated sits right of Delete, on the same row as and vertically centred with Cancel and Done
- Kill agent, Cancel, Done and Resume are right-aligned, in that order
- The off hint never renders; the on hint is unchanged
- Checked in the running app: normal width, expanded, graph side panel, and with a live agent
- Tests and `feature-map.md` match the new layout

## Out of scope
- Full auto behaviour, Next Lane rules, the on hint's wording, the board's ready badge
- Swimlane settings, New ticket and other modals

## Open questions
None

## Design
Mock: `Design/t326-ticket-modal-updates.html` (on the app's real CSS; its first style block is the CSS to port). Attached to the ticket as "Design 1". Stitch timed out with no screen.

- **Header:** `#326` lines up with the title field's left edge. The right group fits one row at 760px with Go to tab showing
- **Footer markup:** Delete, the timestamps `<p>`, then Kill agent through Resume inside a `ticket-modal-header-group is-actions` div, so the actions wrap as a block and stay right-aligned
- **Live agent at 760px:** still one row. The two dates stack, breaking between them, never inside one (each date in its own span)
- **Wraps to a second row:** Kill agent plus Resume at 760px, and the graph panel. Delete and the dates stay left on the first row
- **Auto margin:** drop it from `.agent-run-status`. The timestamps take the free space with `flex: 1 1 0` instead of an auto margin
- **Delete:** same outlined red trash button, 40px, same hover tint. Its header-only rules go away

Checked as mock markup in Electron at 760px, expanded, and graph panel 440px and 280px; light, plus one dark frame. Not checked: the running app, high-contrast themes.
