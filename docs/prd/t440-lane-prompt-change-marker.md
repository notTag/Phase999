# PRD: Ticket #440, mark lanes that have a prompt change waiting

## What
A marker on the ⚙ button in a lane's header on the board, shown while at least one proposed change to that lane's saved prompt (#425) is waiting. Clicking it opens that lane's settings, where the proposal is.

## Who it's for
Anyone running agents on a board whose merged pull requests carry prompt changes.

## Problem
#425 shows proposals only inside a lane's settings, and nothing on the board says which lane has one. The user has to open every lane to find out, so a change can sit unseen while agents keep running on the old prompt.

## How it should work

### When the marker shows
- A proposal is waiting when `isProposalWaiting` (`src/shared/promptProposals.ts`) says so: not dismissed, and at least one change not applied. Outdated changes count
- It is compared with the lane's **saved** prompt: `agentPrompt`, or `laneOrchestratorPrompt(lane, app default)` for the orchestrator. The settings compare with the text in the prompt box, so the two can differ while the user has unsaved typing. That is expected
- One marker per lane, however many proposals wait
- It shows on No status too, with the workflow locked, and when the lane runs a script or nothing
- Files that can't be used never cause a marker

### Clicking it
- Opens that lane's settings, like ⚙. The proposals are already at the top, so nothing needs scrolling
- Enter and Space do the same. A press never drags the lane, and a double click never starts a ticket

### When it goes away and comes back

| Action | Marker |
|---|---|
| Accept the last unapplied change, accept all, or dismiss | Goes away without a reload |
| Accept all, with an outdated change left | Stays until that proposal is dismissed |
| Cancel undoes the accept, or "Show dismissed" | Comes back |
| The prompt is changed outside the app so the change is applied | Goes away at the app's next refresh |

### When the files are read
- When the board opens, when the project changes, when a lane's settings open, step to another lane or close, and when the window gets focus with no lane settings open
- Focus is skipped while settings are open: the click that brings the window back could otherwise land on a list that just moved. Closing the settings reads again, so nothing is missed
- One read covers the whole project. The board and the settings use the same result
- A failed read keeps the last result for that project and logs a warning. No error is shown
- The read is local git only. A merge made elsewhere shows after the next fetch or pull, as in #425

## Technical direction
Code read at `c29899fd`. A developer may pick another shape if the behavior above holds.
1. **Shared files:** a small Pinia store in `src/stores/` holding `PromptProposalFile[]` per project path, with one `load(projectPath)` action around `phase999Api.promptProposals`. `useBoardContext` runs once per component, so a `ref` inside it would not be shared
2. **Reads:** in `BoardView.vue`, one watch on project path and `openLaneId`, plus a `focus` listener that is removed on unmount. Remove the `onMounted` read in `PromptProposals.vue`, so opening settings doesn't read twice
3. **Which lanes:** one computed set of lane ids. Parse with `sortPromptProposals` in its own computed, so ticket changes don't parse the files again
4. **Orchestrator default:** `orchestratorContextFor(autoRunTerminal(lane)).appDefaultPrompt`, as `LaneSettingsModal.vue` does. Share it rather than copying it
5. **Marker:** an `aria-hidden` SVG inside the existing ⚙ button in `BoardLanes.vue`, which already emits `openLane`, has `@dblclick.stop` and doesn't start a lane drag. Only its content, `title` and `aria-label` change. No second button
6. No change to the main process, IPC, saved data or either storage backend
7. **Docs:** the lane header list and "When it is read" in `feature-map.md`

### Watch out for
- **Files are keyed by the project they were read for.** A slow read for project A that ends after switching to B must not show on B. For two reads of one project, the last one started wins
- **Dismiss drops saved dismissals for files that aren't in the list** (`dismissPromptProposal` gets `existingKeys`). With another project's files, or an empty list, it would erase good ones. `PromptProposals.vue` must use only the current project's files
- **Focus after closing the settings:** it belongs on that lane's ⚙, also after the marker is gone. The button stays in place, so don't re-create it when the marker comes or goes

## Acceptance criteria
The ticket's list stands. In addition:
- [ ] Opening a lane's settings reads the files once, not twice
- [ ] A slow read for the previous project doesn't show markers on the new one, and dismissing there keeps earlier dismissals
- [ ] A failed read leaves the shown markers as they were
- [ ] With settings open, window focus doesn't change the list. Closing them reads again
- [ ] A lane on the app default orchestrator prompt shows the marker for a waiting orchestrator proposal
- [ ] After an accept clears the marker, closing the settings puts keyboard focus on that lane's ⚙

### How to test
- Unit tests: which lanes are marked, shown, hidden and cleared, the project switch race, a failed read
- In the running app: a test instance named with #440, on a scratch repo and its own database. Never the live prompts. Close it when done

## Out of scope
As listed on the ticket, plus:
- A count of waiting proposals in the marker
- Watching the repo for new commits while the window stays focused

## Design
Mock: `Design/t440-lane-prompt-change-marker.html` (new CSS at its top), attached to the ticket as "Design 1". Built on the app's CSS: Stitch timed out and left no screen.
- **Look:** a 16px outlined square with a ± sign on the top right corner of ⚙, in the theme's text color on its surface color
- **Against the unseen count:** that is a filled round number beside the ticket count. The marker differs in shape, content and place
- **Tooltip:** "Lane settings: a prompt change is waiting". Without a marker it stays "Lane settings"
- **Screen reader label:** "Lane settings for In Development, a prompt change is waiting"
- **Motion:** none. It appears and goes away at once
- **Same on every lane:** No status and a locked workflow included

### Measured in the mock
- 200px lane, "Merge Request Review", 12 tickets, 3 unseen: the name keeps 34px, the same as without a marker. A separate button would leave 2px
- Lowest contrast of the ± on its background across the 17 themes: 4.1:1 (Solarized Light)
- Not checked: the running app, which In Development covers

## Decisions
By the PRD agent, from the code:
- **PRD needed:** when to read, what a late read does and what happens on focus were open choices
- **Read again when settings close, and skip focus while they are open:** avoids moving Accept under the pointer. Changes the ticket's "when the window gets focus"
- **Saved prompt, not unsaved typing:** the board only knows the saved text, and agents run on it
- **No count:** the settings list the proposals, and the header already has two numbers

By the Design agent:
- **On ⚙, not a button of its own:** both would open the same settings, and a fourth button leaves no room for the name in a narrow lane

By the In Development agent:
- **Closing settings always focuses that lane's ⚙:** also when no marker was there, so the keyboard position doesn't depend on proposals
- **An older read may show until a newer one ends:** it never replaces a newer one, and nothing is lost when the newer one fails
- **API backend checked by code only:** the marker uses the same saved lanes and preferences on both backends, and the files come from local git

By the Merge Request Review agent:
- **A held key doesn't press ⚙:** closing the settings with a held Enter would have opened them again, because focus lands on ⚙
- **A failed default branch lookup still clears the markers:** `readPromptProposals` (#425) returns no files then, the same as for a project without git. The next read brings them back, and the main process is out of scope here
- **The settings show the last files while they read again:** the read took 68 ms in the running app, too short to click a list that then moves. Starting empty would move the fields below it instead
- **API backend not run:** Docker's engine was down on this machine. The diff has no change under `electron/`, `server/` or in the storage calls

## Open questions
None
