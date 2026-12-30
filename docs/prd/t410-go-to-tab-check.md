# PRD — Ticket #410: Go to tab checks that the tab is still open

## What we're building
The ticket modal checks whether the agent's terminal tab is still open. If it isn't, **↗ Go to tab** is inactive and its hover text says why. The red "That tab is no longer open." label leaves the modal header.

## Who it's for
Anyone who opens a ticket in the desktop app to get back to its agent's terminal tab.

## Problem
The button shows whenever a local terminal run is on record, so it looks usable after the tab has closed. The user finds out only by clicking.

## How it should work

| Check or click result | Button | Hover text |
|---|---|---|
| Check still running for a newly opened ticket or new run | Active | As today |
| Tab open (`found`, `ambiguous`, `split-panes`) | Active | As today |
| Tab not found, by the check or on click | Inactive | "That tab is no longer open." In iTerm2: "Couldn't find that tab. It may be closed, or the agent renamed it." |
| Check failed, or Warp | Active | As today |
| Click failed for another reason, such as macOS refusing control | Active | As today, with the error in the header |

- The check runs when a ticket opens, when the modal switches ticket, when the ticket's run changes and when the app window regains focus. There is no polling
- The check never brings a terminal to the front or launches one
- An inactive button keeps keyboard focus, and clicking it does nothing
- Which tickets show the button does not change

## Decisions (PRD agent)
- **A re-check on window focus keeps the last state until it answers.** An inactive button doesn't flash active each time the user returns to the app. A new ticket or run starts active
- **The newest result wins.** A click cancels any check still in flight, so an older "found" can't undo a "not found" from the click
- **A click's result is also ignored after the modal switches ticket.** Today its message can appear on the next ticket
- **A failed re-check makes the button active again.** This also covers Warp: if Warp isn't running, a click makes the button inactive, and returning to the app makes it active again
- **Saved-data refreshes alone don't start a check.** The app refreshes tickets on every focus inside the modal, and marking a run as seen edits it

## Technical direction
1. `TicketModal.vue`: watch plain values (ticket id, and the run's `at`, `status`, `terminalId` and `tabTitle`), not the `agentRun` object, for the last decision above
2. Call `phase999Api.findTerminalTab` only when `showsGoToTab` is true. Skip Warp, whose check always throws. One request counter covers checks and clicks
3. Add a `window` `focus` listener, removed on unmount
4. `focusAgentTab.ts`: let the modal tell "tab not found" from other failures. The Open Tab modals keep the same messages, and a miss still triggers the run check (#378)
5. Use `aria-disabled` with a click guard. `src/styles/ticket-modal.css` already styles it
6. Update `feature-map.md` (the "↗ Go to tab" entry)

## Tests
- Open, not open (default and iTerm2 wording), check failed, Warp
- Tab gone on click: inactive, no header label. Another click failure: message in the header
- Ticket switched during a check, and during a click: the late answer is ignored
- Window focus re-checks, and the listener is gone after unmount
- Clicking an inactive button doesn't call `focusTerminalTab`
- Update "shows a Go to tab failure inside the header, after its controls" to use a rejected focus call

## For Design
- The inactive look, in light and dark themes. Hover text is the only explanation once the label is gone
- The header label was announced to screen readers (`role="status"`). Decide how a click that finds no tab is announced

## Known limits
- A tab that closes while the app stays in front shows as open until the next check or a click
- A renamed tab counts as not found (#387)

## Out of scope
- The board and Dashboard Open Tab modals
- Exact tab focus or tab checks in Warp
- Kill agent and "Agent running" states (#378)


# Design — Ticket #410
Design 1 (attached) is a screenshot of `Design/t410-go-to-tab-check.html`, drawn with the app's own CSS in light and dark. Follow it for looks. Stitch screen `ebea6dd8cb5d4e439381a0430148948d` (project 11619235795664756494) shows the same two states, but its colors, icon buttons and tooltip are not the app's.

## Look
- **Active:** no change
- **Inactive:** the existing `aria-disabled` header style (55% opacity, `not-allowed` cursor). The label stays "↗ Go to tab" and the button keeps its place, so the header doesn't shift. No new color, icon or badge
- **Hover text:** the native `title`, as on the other header buttons. No custom tooltip
- **Other click failures:** the red line under the controls stays as it is

## Needs new code
- **No highlight when inactive.** Today's hover rules skip only `:disabled`, so an `aria-disabled` secondary button would still light up. Add to `src/styles/ticket-modal.css`, right after the header's `button.secondary` hover rule:
  ```css
  .ticket-modal-actions-header button.secondary[aria-disabled='true']:hover {
    border-color: var(--color-border);
    background: var(--color-surface-raised);
  }
  ```
- **Keep focus during a click.** Replace `:disabled="goingToTab"` with the same `aria-disabled` and click guard, true while the click is pending or the tab is gone. A real `disabled` can drop keyboard focus. The button also stays dimmed from click to "not found", with no flash. Keep the active hover text while the click is pending

## Screen readers
- When a click finds no tab, announce the hover text once through a visually hidden `role="status"` line. Keep the line mounted while the button shows, and fill it only on that click. `.release-announcement` in `src/styles/release.css` has the hiding styles
- Clear it when the ticket or run changes, on the next click, and when a check makes the button active again
- Background checks announce nothing. The button already reads as unavailable, with the hover text as its description

## Extra tests
- A click that finds no tab fills the status line; a background check doesn't
- The button is never `disabled`, including while a click is pending, and a second click then does nothing

## Known limit
- Native hover text doesn't show on keyboard focus, the same as ▶ Run today
