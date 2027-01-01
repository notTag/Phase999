# PRD: Launch queue view (#463)

Required: yes. It is a new view, and it leaves choices about ordering, updates and other boards' tickets.

This PRD is the spec. Where it differs from the ticket, the PRD wins.

Branch `t463-create-a-launch`, worktree `.worktrees/t463`.

## What we're building
A third button in the board's view switch. It opens a **Launch queue** view in place of the lanes: every ticket that is starting or waiting to start, in order, for all boards.

The queue itself exists (#403, #435, #436). This ticket only shows it.

## Who it's for
The user, who starts many agents at once, often on several boards.

## Problem it solves
Starts over the limit wait, but each waiting ticket says so only on its own card. Nothing shows the order, how many are ahead, or what is starting now.

## How it should work

### 1. Opening it
- The switch has three buttons: Graph view, Swimlane view, **Launch queue**. The new one is last, so the other two keep their order
- Tooltip and accessible name "Launch queue", `aria-pressed` like the others. The highlight slides to it
- Switching views closes an open ticket, as today. The view isn't remembered: a board opens in Swimlane view, as today
- The button shows no count

### 2. The view
- A heading, "Launch queue", and a summary: "2 of 3 starting · 4 waiting". "3" is the **Agents starting at once** setting
- If the limit was lowered while more were starting: "3 starting, limit 2 · 4 waiting"
- One list. Starting tickets first, then waiting ones, each group in the order the tickets joined
- Each row: state, ticket number, title, lane, project. A waiting row also shows its place in line, counted from 1 among waiting tickets
- A waiting row has **Don't start**, with the card's tooltip ("Take this ticket out of the start queue") and the accessible name "Don't start #12"
- A row of the open board opens its ticket, by click or keyboard. Rows of other boards aren't clickable and show their project
- The board's filters and hidden lanes don't affect the list

### 3. Staying up to date
- While the view is open, it asks the main process for the list once a second. Closed, it asks nothing
- One request at a time: a slow answer never overlaps the next one
- The limit comes with the list, so a changed setting shows within a second

## Cases

| Case | Result |
|---|---|
| Queue empty | "No tickets are waiting to start." and one line: starts over the limit wait here. The summary reads "0 of 3 starting" |
| First answer not in yet | No "empty" text. Nothing or a loading line |
| A request fails | Keep the last list and show "Couldn't load the launch queue. Trying again." It clears on the next good answer |
| Fewer starts than the limit | Only starting rows, no waiting ones |
| A waiting ticket gets its turn | Its row moves to the starting group and loses **Don't start**; the places of the rest go down by one |
| A started agent is up, ends or times out | Its row goes away |
| **Don't start** on a ticket of this window | Same as on the card: it leaves the queue and its card stops saying "Waiting to start" |
| **Don't start** on a ticket another window queued | It leaves the queue, and that window is told, as today |
| **Don't start** just as the turn comes | The existing notice, "#12 is already starting." The row shows as starting |
| **Don't start** on a ticket already gone | No error. The list refreshes |
| **Don't start** clicked twice | The button is disabled until the first click is answered |
| Focus was on a removed row's **Don't start** | Moves to the next row's button, else the previous one, else the heading |
| Same ticket and lane listed twice (one launched, one waiting) | Two rows, each with its own key |
| Ticket moved to another lane while waiting | The row shows the lane it was queued for, and **Don't start** uses that lane. The app then drops it, as today |
| Ticket deleted, or not loaded in this window yet | The row keeps its place and reads "Ticket not found", without a link or **Don't start** |
| Lane or project no longer known | Lane "Unknown lane"; project shows the folder name |
| Postponed start (waits 10 seconds) | Stays at its place as waiting. One behind it may start first |
| Starts from a lane script or headless run | Listed like any other |
| Board without lanes | The view still opens and lists other boards' tickets |
| Ticket on this board but in another workflow | Opens like any ticket |
| Ticket modal open over the list | The list keeps updating. Escape closes the modal first, as in the other views |
| Escape in the view with nothing open | Leaves the board, as in the other views |
| Long title | Cut with an ellipsis, full text in the tooltip |
| Many rows | The list scrolls under the heading |
| App restarted | The queue is empty, as today |
| Browser build | Lists the starts of the web server only, with its limit of 3 |
| ▶ Run or Resume on one ticket, agents on other machines | Not listed: they skip the queue |

## Decisions
- **Ask once a second instead of a push.** The queue changes in seven places and the two builds send events with different code. The list is small and in memory, so asking is cheap and can't miss a change. It also removes the ticket's one risk of growing to 3 points
- **Rows of other boards aren't clickable.** The ticket asks for this board only. A click that changes boards would be a surprise, and the view stays mounted between boards
- **No count on the button.** It would mean asking all the time on every open board
- **The new button goes last**, so nobody's habit for the first two changes
- **The filter row stays as it is** in this view. Hiding it would move the switch under the pointer
- **Rows get an id from the main process.** Ticket and lane can repeat, and an index as key would move focus to another ticket's **Don't start**
- **Every board is listed, filters don't apply, and the limit is the existing setting**: decided in the ticket
- **A ticket that can't be found shows no project** (In Development): the queue's entries carry no project path, so there is no folder name to show
- **A click by keyboard hides a tooltip, like a mouse click** (In Development): the tooltip of a row opened with Enter stayed up and took the first Escape, so the modal closed only on the second. Fixed in `TitleTooltip.vue`, for every button
- **List rows keep their full height** (In Development, `grid-auto-rows: max-content`): under 760px a long list squeezed them and lane and project overlapped. The mock has the same fix
- **Don't start ignores the second click of a double-click and a held Enter** (Merge Request Review): the next row moves into place at once, so the repeat took out that ticket too

## Design
Mock: `Design/t463-launch-queue-view.html`, 6 frames on the app's real CSS. Attached to the ticket as "Design 1". Stitch timed out with no screen. The mock's "NEW CSS" blocks go in `src/styles/ticket-modal.css` (after `.is-graph .view-switch-slider`) and `src/styles/board.css` (after the `.launch-problem` rules). Design wins on wording and looks, the rest of this PRD on behaviour.

### Button
- Icon: a list with a play triangle at its lower right, 20px, stroke 2, `QUEUE_ICON` in the mock
- The switch gets the class `is-queue`, which moves the slider to 80px

### Layout
- Heading (18px) and summary on one line. "· 4 waiting" is left out when nothing waits
- Rows, one line each, at least 40px high, up to 1100px wide. Columns: place, state, number and title, lane, project, **Don't start**
- **Starting**: ▶ in place of a number, "Starting" in bold. No green dot: that means a running agent on the cards
- **Waiting**: its place in bold, then "Waiting"
- No group headings: the first two columns already separate the groups
- **Rows of this board** are filled, with the ticket underlined. Its button covers the whole row, so a click anywhere opens the ticket. **Don't start** lies above it, so buttons aren't nested
- **Other boards' rows** are plain text without fill or hover
- **Don't start** uses `aria-disabled` while its click is answered, not `disabled`, so focus isn't lost
- The list scrolls under the heading, not the page, as the lanes do
- Under 760px (browser build only) lane and project go below the title

### States
- **Empty**, only when nothing starts or waits: "**No tickets are waiting to start.**" and "Starts over the limit of 3 wait here for their turn." The number is the current limit
- **First answer not in yet**: only the heading, no loading line. The answer comes from memory
- **Failed request**: the message stands beside the summary, so rows don't move. It is a `role="status"`. If the first request fails there is no summary and no list, only the message
- The summary isn't a live region: it would talk every second
- No animation when rows come, go or move up

### Checked
- Text contrast is at least 5.3:1 in Solarized Light, Solarized Dark and high contrast
- 960px and 600px wide without sideways scrolling, with long titles, lanes and project names
- Not checked: the running app, other themes, a screen reader

## Execution plan
1. **Shared types**, `src/shared/startQueue.ts`: `ListedStart` (`id: number`, `ticketId`, `laneId`, `isStarting`) and `StartQueueList` (`limit`, `starts`). Pure helper that sorts starting before waiting and numbers the waiting ones
2. **Queue**, `electron/startQueue.ts`: give each `QueuedStart` a counting `id` in `join`; add `list()`. It reads only: it must not call `giveTurns`, and it must not return the session id, script fields or owner
3. **Channel** `start-queue:list`, no payload: `IPC_CHANNELS` and the bridge type in `src/shared/bridgeApi.ts`, the handler in `electron/ipcHandlers.ts`, `electron/preload.cts`, `src/services/webBridge.ts`, `src/services/phase999Api.ts`, `src/stores/projectsApiMock.ts`. No change to `electron/main.ts` or `electron/web/server.ts`: both serve every listed channel
4. **View type**: one shared `BoardViewMode = 'lanes' | 'graph' | 'queue'` for `BoardFilters.vue` and `BoardView.vue`. `TicketModal.vue` keeps `'lanes' | 'graph'`: `BoardView` passes `'lanes'` when the queue is open, so the ticket opens as the normal modal
5. **Switch**, `BoardFilters.vue` and `.board-view-switch` in `src/styles/ticket-modal.css`: third button, third slider position (80px)
6. **View**, new `src/components/board/LaunchQueue.vue`: asks on mount and every second, stops on unmount, and ignores an answer that arrives after that. It finds each ticket by id across `store.state.boards`; the queue's entries carry no project path. Lane name with `boardLaneById`, project name from the snapshot
7. **Don't start** calls `store.leaveStartQueue` with the row's lane id, `{ ...ticket, laneId: row.laneId }`, then asks for the list again. Catch a failed call and show it as an error
8. **`BoardView.vue`**: render it before the "No swim lanes yet" branch, or a board without lanes never shows it
9. **Docs**: `feature-map.md`, the View switch line in 3.3 and a section for the view; the README's start limit paragraph

## Tests
Names include #463.
- `electron/startQueue.test.ts`: `list()` gives join order, state and limit; a repeated ticket gets two ids; a postponed start keeps its place; `list()` gives no turns
- `electron/ipcHandlers.test.ts`: `start-queue:list` answers with ticket, lane, state and id only
- Shared helper: starting first, places counted from 1
- `LaunchQueue.test.ts`: rows from two boards; empty, first load and failed request; limit lowered; **Don't start** passes the queued lane, is missing on starting rows, and moves focus; a row of this board emits its ticket, another board's doesn't; the timer stops on unmount and requests don't overlap
- `BoardFilters.test.ts` and `BoardView.test.ts`: three buttons with the right pressed state; the view opens on a board without lanes; Graph and Swimlane view still work
- In the running app, in a test window named for #463: limit 1, start three tickets on one board and one on another, watch the order, use **Don't start**, change the limit, check with two windows. Close the window afterwards

## Checked in this lane
2026-12-31: the 67 existing tests of the queue pass on this branch (`electron/startQueue.test.ts`, `src/stores/startQueue.test.ts`, `src/stores/headlessStartQueue.test.ts`). The ticket's first criterion holds.

## Checked in the running app
2026-12-31, isolated test app, real headless script runs on two boards: order and places, turns, **Don't start** and its focus, limit raised and lowered, a second window taking out the first one's ticket, keyboard open and Escape, Graph and Swimlane view, 960px and 600px wide, dark and Solarized Light. Not checked: the browser build in a browser, a screen reader.

## Done when
The ticket's acceptance criteria and every row under Cases hold, and typecheck, lint and tests pass.

## Out of scope
As in the ticket: changing the limit here, reordering, keeping the queue after a restart, a limit on running agents, #381 and #458.
