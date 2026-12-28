# PRD — #363 Auto-run separate windows

Branch `t363-auto-run-separate` · worktree `.worktrees/t363`

## Verdicts
- PRD required: yes. New modal controls, a saved choice that later handoffs follow, and four terminals that behave differently
- Next lane: Design. Two new checkboxes in the Auto Run modal (Next Lane rule 1)

## What we're building
Two checkboxes in the Auto Run modal's Sessions section that choose which terminal window each kind of session opens in:
1. **Ticket agents in a separate window** from the lane orchestrator. Unchecked: same window
2. **Lead orchestrator in a separate window** from the lane orchestrator. Unchecked: same window

## Who it's for
The board owner running ticket agents, lane orchestrators and a Lead in terminal tabs.

## Problem it solves
Window layout is fixed per terminal. Ghostty always splits tickets from orchestrators, and Terminal, iTerm2 and Warp never do.

## How it should work

### Checkboxes
| | Ticket checkbox | Lead checkbox |
|---|---|---|
| Shown when | the run has tickets | "Start a Lead orchestrator" is ticked and can start |
| Hidden for | Headless, orchestrator-only runs | Headless, Lead unticked or already running |
| Default in Ghostty | checked | unchecked |
| Default in Terminal, iTerm2, Warp | unchecked | unchecked |

- The defaults are each terminal's layout today, so nothing changes until the user picks something
- Switching the terminal in the modal updates a box to that terminal's default, unless the box has a saved choice or was changed in this dialog
- Ticket agents from one run are always tabs of one window

### Window groups
| Tickets | Lead | Windows |
|---|---|---|
| separate | same | tickets / orchestrator + Lead |
| same | same | all together |
| same | separate | tickets + orchestrator / Lead |
| separate | separate | tickets / orchestrator / Lead |

A group with no tabs opens nothing.

### Saved choice
- Saved on Run, not on Cancel, per project and per user. One choice covers every terminal
- Save a box only if the user changed it in this dialog. An untouched default is never saved, or running once in Terminal would change the layout in Ghostty
- Later full auto handoffs follow the saved choice
- A Lead started from the Open Tab modal follows the saved Lead choice

### Per terminal
- **Ghostty:** the group replaces the role in the window key. "Same window" uses the orchestrator window's key, so later handoffs join it. A separate Lead gets its own key. Keys still include the project and the active Space, so a launch from another Space opens a window there
- **Terminal, iTerm2:** one launch script per group. Open the group with the ticket tabs last: if another group fails, no ticket agent is left running while its ticket is marked failed. Neither can add to an earlier window, so each later launch opens a new one, as today
- **Warp:** supported, no disabled checkbox
	- Two or more groups → one launch configuration with one `windows:` entry per group
	- Tickets, no orchestrator to open (already running), box checked, started from the modal → a new window
	- Lead only, box checked → a new window
	- Every full auto handoff → today's path (focused window), with or without an orchestrator tab. Warp can't list its tabs, so each handoff opens the orchestrator again and would otherwise open two more windows
	- Everything in one group → today's path
- When the box is unchecked and the orchestrator is already open, only Ghostty can join its window. In Terminal, iTerm2 and Warp the modal shows a hint: "<terminal> can't add tabs to a window that's already open, so this covers only sessions opened by this run." For Warp: "Warp adds later tabs to whichever of its windows is focused."

## Verified
- Warp 0.2026.12.09, with a window already open: a launch configuration with two `windows:` entries opened exactly two new windows, ran all three tabs' commands, and closed both windows on `exit 0`
- Closing, listing and focusing tabs (`TERMINAL_TAB_RECIPES`, `TAB_FOCUS_MATCHES`, `TAB_TITLE_LISTINGS`) loop over every tab of every window by title, and Warp closes by session id. None depend on the window, so sharing one needs no prompt change. Read in code, not run

## Implementation pointers
- Pass a window choice (tickets separate, Lead separate) through `AutoRunChoice` → `launchTerminalAutoRun` → `store.autoRunLane` → `lane:auto-run`; validate it there. No choice sent → the terminal's default
- Build the groups once, in a pure function. The handler already has tickets, orchestrator and Lead apart before it flattens them into `allTabs`, so don't work the Lead out from its title
- Ghostty: `tabsByRole` and `ghosttyWindowKey` take the group. Open In and Resume tabs carry no choice and keep today's window
- Warp: `warpLaunchConfigYaml` writes one window today; give it a list of groups
- Saved choice: a new optional `BoardPreferences` field next to `autoRunDefaults`. Not inside it: `knownAutoRunDefaults` keeps only non-empty strings. `getBoardPreferences` already returns extra saved fields
- Handoffs: `startFullAutoHandoffs` (`src/stores/agentRuns.ts`) already reads the board preferences. Open Tab Lead: `launchLead`, same file

## Tests and docs to update
- Unit: the four group combinations, empty groups, per-terminal defaults; Ghostty keys when shared and separate, with a handoff reusing the shared window; Warp YAML with one and with several windows
- IPC: a malformed choice is rejected; no choice behaves as today
- Modal: when each box shows, defaults on terminal switch, only changed boxes emitted for saving
- Store: a handoff and an Open Tab Lead use the saved choice
- Manual: Ghostty, Terminal, iTerm2 and Warp, both layouts, with "t363" in the test tab titles. Close every test window afterwards
- `feature-map.md`: the terminal list, the Auto Run dialog, the Lead orchestrator entry ("Ghostty puts it in the orchestrator window")

## Acceptance criteria
- Ticket box checked: ticket agents share one window without the orchestrator. Unchecked: orchestrator and tickets opened by the run share one window
- Lead box checked: the Lead opens in its own window. Unchecked: it shares the lane orchestrator's
- Both work in Ghostty, Terminal, iTerm2 and Warp
- With no saved choice and untouched boxes, every terminal opens the same windows as before
- Ghostty, "same window" saved: a full auto handoff adds its tab to the orchestrator's window while that window is open on the same Space
- Visibility follows the table above

## Out of scope
- One window per ticket agent
- Moving sessions that are already open
- Headless runs
- Reusing windows across launches in Terminal, iTerm2 or Warp
- Remembering Ghostty windows across app restarts
- A setting for this in Auto-Run defaults

## Design
Mock: `Design/t363-auto-run-separate.html`, on the app's real CSS, showing 8 states. Its "NEW CSS" block goes in `src/styles/ticket-modal.css`. Attached to the ticket as "Design 1". Stitch screen `584324f9c6574179939b6a67ebe5c747` shows state 1 only; the mock wins where they differ.

- **Ticket box:** "Open ticket agents in a separate window from the orchestrator". Under the worktree hint, above "Start a Lead orchestrator"
- **Lead box:** "Open the Lead in a separate window from the orchestrator". Under the Lead hint, indented so it reads as part of "Start a Lead orchestrator". Appears when that box is ticked, goes away when it is unticked, locked or already running
- **Style:** the existing `.checkbox-label` and `.field-hint`. The only new class is `.auto-run-lead-window`, for the indent
- **"Already open" hint:** the PRD's text, in Terminal, iTerm2 and Warp, whenever a visible box is unchecked. The dialog doesn't check whether the lane orchestrator is open, so the hint doesn't depend on it
	- Shown once, under the first unchecked box: the ticket box, else the Lead box (indented with it)
	- Every unchecked box points to it with `aria-describedby`. No hint in Ghostty, or when every visible box is checked
- **Hiding a box** keeps its value: untick and re-tick the Lead, or go to Headless and back, and a changed box stays as the user left it
- **Terminal switch:** an untouched box changes to the new terminal's default at once, with no message
- **Motion:** none added. The dialog is centred, so it grows a little both ways when the Lead box appears, as it already does when switching to Headless

Checked as a static mock in headless Chrome: Solarized Light and Solarized Dark. Not checked: the running app, high-contrast themes, windows under 640px, keyboard and screen reader use.

## Open questions
None
