# PRD — #385 Close an agent from the Open Tab modals

Branch `t385-open-tab-updates` · worktree `.worktrees/t385` (`/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t385`)

## Verdicts
- PRD required: yes. The app gets its first command that closes a terminal tab, and a wrong match would end the wrong agent
- Next lane: In Development (design done)

## Design
Mock: `Design/t385-open-tab-close-agent.html`, on the app's real CSS, 11 frames. Its "NEW CSS" block goes in `src/styles/modal.css`, after the `.open-tab-*` rules. Attached to the ticket as "Design 1". Stitch timed out with no screen. Where wording here differs from the tables below, this section wins.

- **x button:** `×`, 40×40 secondary icon button, 4px to the right of the row and outside its border, on every running row, headless too. Red on hover and keyboard focus. The Lead's "Not running" row has none
- **Label and tooltip:** "Close agent on #385", "Close Design orchestrator", "Close Lead orchestrator". Headless rows say "End" instead of "Close"
- **Confirmation:** the existing `ConfirmDeleteModal` on top of the Open Tab modal, focus on Cancel. Cancel and Esc put focus back on the x
- **Which text:** read the run's status when the confirmation opens
- **Dashboard:** the question adds the project, since two projects can share a lane name or ticket number: "Close the Design orchestrator in acme-web?" In both modals a row on another machine adds "on mac-mini"

| Row | Heading and button | Question | Detail |
|---|---|---|---|
| Ticket, running | Close agent | Close the agent on #N? | Ends this ticket's agent session and closes its tab. The run is saved as interrupted; Resume stays available. |
| Ticket, run over | Close tab | Close the tab of the agent on #N? | This agent's run is over. Its recorded result doesn't change. |
| Lane orchestrator | Close orchestrator | Close the `<lane>` orchestrator? | Ends the orchestrator and closes its tab. Its ticket agents keep running with nothing watching them. |
| Lead | Close orchestrator | Close the Lead orchestrator? | Ends the Lead and closes its tab. Lane orchestrators and ticket agents keep running. |
| Headless | End agent / End orchestrator | End the … ? | The same, without "and closes its tab" |

- **Closing:** "Closing…" ("Ending…" for headless) replaces the lane name and ↗. The row's go-to-tab is disabled but not dimmed, so the text stays readable. The x is dimmed with `aria-disabled="true"` and ignores presses, not `disabled`, which would drop keyboard focus. Its label becomes "Closing agent on #385". Several rows can close at once
- **Row gone:** if focus was on that row, it goes to the x of the next row in the section, else the previous one, else Run for the Lead, else the modal's Close button. If focus was elsewhere, leave it there
- **Errors:** under the row in the existing red note, `role="alert"`, one per row; a new go-to-tab or close attempt on that row replaces it. Focus stays on the x

| Case | Text |
|---|---|
| Process survives | Couldn't end this agent: it's still running. Its tab was left open. Press × to try again. |
| Machine silent | mac-mini didn't answer, so the agent wasn't ended. Its tab was left open. Check that machine, then press × to try again. |
| Tab still open | The agent has ended, but its tab is still open. Press × to close the tab, or close it by hand. |
| Same, no Accessibility permission | The agent has ended, but its tab is still open. Allow Phase999 in System Settings > Privacy & Security > Accessibility, then press × again. |
| Same title twice | More than one Ghostty tab has this name, so nothing was closed. Close the right one by hand. |
| Split panes | This tab has split panes that Phase999 didn't open, so nothing was closed. Close it by hand. |

Headless rows leave out "Its tab was left open."

- **Retrying the tab only:** no second confirmation, since nothing is left to end. The x is labelled "Close tab of the agent on #385"
- **Motion:** none added

Existing issue, left alone: the confirm button in `ConfirmDeleteModal` is meant to be red, but `button.secondary` overrides `.danger`. It affects the delete and Kill agent dialogs too.

Checked as a static mock in headless Chrome, Solarized Light and Dark. Not checked: the running app, real focus movement, high-contrast themes, a 960px window.

## What we're building
An x at the right end of every agent row in both Open Tab modals: the board's (#336) and the Dashboard's (#366). After a confirmation, it ends that agent's session and closes its terminal tab.

## Who it's for
Anyone running several agents at once, above all with Auto Run, where one board can have a Lead, several lane orchestrators and many ticket agents open.

## Problem it solves
A row can only take you to its tab. To stop an agent you go there and close the tab by hand, or open the ticket and use Kill agent, which doesn't close the tab itself. The app can't stop an orchestrator running in a tab at all.

## How it should work

### Flow
1. Press x. A confirmation names the agent. The row's go-to-tab action does not run
2. Confirm. The x is disabled and the row shows it is closing. Other rows stay usable
3. The session ends, then the tab closes
4. The row goes away, the section count drops and the modal stays open

Cancel and Esc close only the confirmation, not the Open Tab modal.

### Confirmation text
The wording is Design's to refine; the facts must stay.

| Row | What it must say |
|---|---|
| Ticket agent, running | Ends the agent on #N and closes its tab. The run is saved as interrupted; Resume stays available |
| Ticket agent, finished | Closes the tab of the agent on #N. Its recorded result doesn't change |
| Lane orchestrator | Ends the `<lane>` orchestrator and closes its tab. Its ticket agents keep running with nothing watching them |
| Lead | Ends the Lead and closes its tab. Lane orchestrators and ticket agents keep running |
| Headless row | The same, without mentioning a tab |

### What each row does

| Row | Ending the session | Tab | Saved |
|---|---|---|---|
| Ticket, running, with a session id | Same as Kill agent, on this Mac or over ssh | Closed | `interrupted`, as Kill agent saves it |
| Ticket, running, no session id | By the tab's tty (below) | Closed | `interrupted` |
| Ticket, finished | By the tab's tty | Closed | Nothing |
| Lead or lane orchestrator in a tab | By the tab's tty | Closed | Nothing: no run is saved for these |
| Headless ticket | Same as Kill agent | None | `interrupted` |
| Headless Lead or lane orchestrator | `stopHeadlessOrchestrator` | None | `stopped`, as today |

### Results

| Case | What shows |
|---|---|
| Session ended, tab closed | Row goes away |
| Tab was already gone, or closed itself when its agent ended | Row goes away |
| Session couldn't be ended (process survives, machine doesn't answer) | Row stays with the reason. The tab is not closed |
| Session ended, tab couldn't be closed | Row stays, saying the agent has ended and the tab is still open. Pressing x again retries the tab only |
| Two or more tabs in that terminal have this title | Row stays, saying so. Nothing is ended or closed |
| The tab has split panes the app didn't open (Ghostty) | Row stays, saying to close it by hand. Nothing is ended or closed |
| Last row of a section or project closed | Same as if the modal had opened without it: "None active", a dropped Dashboard group, or the Lead's "Not running" with Run |

## Settled questions
- **Order:** find the tab, end the session, close the tab. A tab with nothing running in it gives the terminal no reason to ask about running processes, and tab commands end in `; exit 0`, so many tabs will close themselves
- **Which process to end:** the processes on the matched tab's tty. Ghostty, iTerm2 and Terminal all expose it to AppleScript. Matching by session name is not safe: a lane can have a tab and a headless orchestrator under the same name, and both would end
- **Terminal's ⌘W:** use it only when the tab is still there and shares its window with others. A window with one tab can be closed with `close`, with no keystroke. ⌘W needs the Accessibility permission that Auto Run already needs to open tabs in Terminal. Without it, the "tab couldn't be closed" message names the permission
- **An orchestrator on another machine:** ending the local `ssh -t` drops the remote terminal, which ends the agent. Claude Code exited about 2 seconds after its terminal went away in a local test. Not tested over ssh; see Tests
- **Ticket agents left behind by a closed orchestrator:** the confirmation says so
- **Auto Run after closing an orchestrator:** nothing is switched off. A later Auto Run may open a new one

## Requirements
- R1: A new IPC call beside `terminal:focus-tab`, taking a terminal id and title, validated the same way. The title goes in as an argument (`osascriptArgs`), never inside the script text
- R2: Match the whole title, case-sensitive, using the same property as `focusTabOsascriptArgs`. Count matches first; act only on exactly one
- R3: Save the matched tab's own reference (Ghostty tab id, iTerm2 session id, Terminal tty) before ending anything, and close by that. Titles can change once the agent ends
- R4: End everything on that tty except the login shell: TERM, wait, then KILL what's left, as `killAgentSession` does. Check the tty again just before signalling. Never signal when it is empty or unreadable
- R5: iTerm2: close the matched session only, so the user's other panes stay
- R6: Terminal: before ⌘W, check that Terminal is frontmost and the front tab is the matched one. If not, don't press it
- R7: `killTicketAgentRun` must tell its caller whether it worked. Its current callers keep today's behaviour
- R8: Errors from x show under the row only, not also in the app's error banner
- R9: The x sits beside the row's button, not inside it
- R10: Dashboard rows have the project path added to their key, and the Lead's and lanes' names are rewritten. The x needs the real project path, lane id and ticket, so pass those on `OpenSession` rather than reading them back from the key
- R11: Update the open lists from the result. Don't recheck every terminal after each close

## Acceptance criteria
- [ ] Add an 'x' to the right of each agent. When pressed, the agent session will be ended and the tab will be closed
- [ ] The x is on every running row in both modals: Lead, lane orchestrators and ticket agents
- [ ] It asks for confirmation first, naming the agent, with the facts in the table above
- [ ] Pressing x never triggers go-to-tab
- [ ] While closing, that x is disabled and the row shows it; other rows stay usable
- [ ] On success the row goes away, the count updates and the modal stays open
- [ ] On failure the row stays with the reason in red under it, announced to screen readers
- [ ] A running ticket agent is saved as `interrupted` with Resume offered, and the ticket stays in its lane
- [ ] A finished ticket agent's tab closes and its saved result is unchanged
- [ ] A headless row only ends the session
- [ ] With two tabs of the same title, neither is touched and the row says why
- [ ] A lane with both a tab and a headless orchestrator: closing one leaves the other running
- [ ] No terminal shows its own "process still running" prompt in Ghostty, iTerm2 or Terminal
- [ ] The x works from the keyboard, has a label naming the agent, and focus lands somewhere sensible once the row is gone
- [ ] Esc on the confirmation leaves the Open Tab modal open, on the board and the Dashboard
- [ ] Go to tab, Kill agent and the Lead's Run button behave as before

## Tests and docs to update
- Unit: the script for each terminal (none, one and two matches; a title with quotes), tty process selection, each row of the results table
- Component: confirmation per row type, no go-to-tab on x, closing state, error under the right row, counts and empty states, two projects sharing a lane id
- By hand, in windows titled with #385 and closed afterwards: each terminal with one tab and with several, and Terminal without Accessibility permission
- By hand: an orchestrator on a remote machine, checking there that its process is gone. If it isn't, end it over ssh before closing the tab
- `feature-map.md`: 2.1a, 3.1a, and the note on Accessibility permission

## Code pointers
- Rows: `src/components/OpenTabRows.vue`, `src/components/openTabFocus.ts`
- Modals: `src/components/board/OpenTabModal.vue`, `src/components/DashboardOpenTabModal.vue`, shell in `src/components/OpenTabDialog.vue`
- Session list: `src/shared/openSessions.ts`, `src/stores/openSessions.ts`
- Ending sessions: `killTicketAgentRun`, `killedRun` and `stopHeadlessOrchestrator` in `src/stores/agentRuns.ts`; `electron/agentSessionKill.ts`
- Tabs: `focusTabOsascriptArgs` in `electron/terminalLaunch.ts`; `terminal:focus-tab` in `electron/ipcHandlers.ts`
- Existing close scripts to learn from: `TERMINAL_TAB_RECIPES` in `src/shared/orchestrator.ts`. They act on the first match, so don't reuse them as they are
- Existing confirmation: "Kill agent" in `src/views/BoardView.vue`

## Out of scope
- Closing several agents at once
- Changing Kill agent in the ticket modal or the card's right-click menu
- Listing Warp tabs: Warp can't list them, so its sessions don't appear in these modals
- The per-lane open tab button (#367). It reuses this modal, so its rows get the x too

## Related
#281 Kill agent · #336 and #366 Open Tab modals · #359 Stop for background runs · #367 per-lane button · #378 closed tabs still shown as running

## Open questions
None
