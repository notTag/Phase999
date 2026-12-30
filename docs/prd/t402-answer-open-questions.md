# PRD: Questions view (#402)

Required: yes. It adds a view, and what the user types there must not get lost.

## What we're building
A Questions view on each board. It lists what agents asked, takes the user's answer, and shows whether the answer reached the agent. The board shows how many questions are open.

This is the middle of three tickets:
- #450 (first): stores questions and marks them over when a ticket moves on
- #402 (this one): shows them and takes the answer
- #451 (last): tells agents how to ask, wait and confirm. Until it ships, only questions written by hand through #450's commands show up here

## Who it's for
Anyone running several agents on a board, who today looks through tabs and two markdown files to find what is waiting on them.

## Problem
Questions are spread over files and tabs, answers are carried to the right tab by hand, and answered questions stay listed as open.

## How it should work

### On the board
- A **Questions** control in the title strip opens the view. With open questions it shows their number; with none it shows no number but still opens the view
- The number counts open questions only, for the whole board. Board filters, hidden lanes and the active workflow don't change it
- The number is visible at every window width the app allows (960px and up), so it can't be hidden inside the ⋯ menu
- It works in the browser build too. Only Go to tab needs the desktop app

### The view

| Group | Holds | Order |
|---|---|---|
| Open | Questions waiting for an answer | Oldest first |
| Not delivered yet | Answered, not confirmed by the agent | Oldest answer first |
| Ended | Delivered, over and withdrawn. Closed by default | Newest first |

- Each question shows its text, the recommendation if there is one, who asked (ticket agent, lane orchestrator or Lead), the ticket, the lane it was asked in, and its age. Hovering the age gives the date and time
- A board question shows no ticket. If its ticket or lane no longer exists, the question still shows, without a link
- An answered question also shows the answer. An ended one says how it ended: "Delivered", "Over: #N moved on" or "Withdrawn by the agent"
- Text is shown as plain text with its line breaks. Nothing in it is run, rendered or turned into a link
- With no open questions the view says so

### Answering
- Each open question has a text field and **Send**. Enter adds a line; ⌘Enter or Ctrl+Enter sends
- The answer is saved exactly as typed, spaces and line breaks included. Send is unavailable while the field is empty or only spaces
- While it saves, that question can't be sent again. The others stay usable
- A sent answer can't be changed, because the agent may already have acted on it. The view says so next to Send

| Result | What the user sees |
|---|---|
| Saved | The question moves to "Not delivered yet", then to Ended as "Delivered" once the agent confirms |
| Someone else answered first | "Already answered", with the answer that counts. The user's own text stays and can be copied |
| The question was over or withdrawn meanwhile | What happened. The user's text stays and can be copied. If it is over, Reopen is offered |
| The save failed | The reason. The text stays, and Send works again |

### Unsent text
- Text typed but not sent is kept per question when the view closes, a ticket opens or the user visits the Dashboard, until the app window closes
- An outside change never replaces, clears or moves the field the user is typing in
- If a question ends while the user has unsent text for it, the question stays in place with that text until they copy it, reopen the question or close the view

### Not delivered yet
- **Copy** copies the answer exactly as typed
- **Go to tab** brings the tab of the session that asked to the front
- There is no time limit and no warning: an agent that is busy may confirm later, and the ticket's next agent gets the answer otherwise (#451)

### Go to tab
- Offered on open and undelivered questions
- **Ticket agent:** only while the ticket's latest run is the session that asked. After another run started, the button is gone, so the user never lands in the wrong agent's tab
- **Lane orchestrator and Lead:** the tab with that lane's or the Lead's title
- Not offered for headless sessions, sessions on another machine, or the browser build
- If the tab is gone, the existing "That tab is no longer open" message shows on that question

### The ticket link
Opens the ticket and closes the Questions view. Unsent text is kept.

### Reopen
- Only questions marked over have it. It puts the question back under Open, with its original text and age
- Reopening doesn't move the ticket or start an agent. The view says the answer goes to the ticket's next agent if the one that asked has ended
- If someone else reopened it first, the view just shows it as open

## Technical direction
Line up names with #450 once it has merged; merge `main` first.

1. **Pure logic** in `src/shared/`: put questions in the three groups, sort them, count the open ones. No Vue or Electron
2. **Asker to tab**, next to `runTabTitle` in `src/shared/openSessions.ts`. Ticket: compare the question's session id with `ticket.agentRun.sessionId`, then use `canGoToAgentTab`. Lane and Lead: `orchestratorTabTitle` and `leadOrchestratorTabTitle`, looked up once with `checkTabsAmong` when the view opens. Focus with `focusAgentTab`
3. **View:** its own component in `src/components/board/`, opened from `BoardView.vue` the way `OpenTabModal` is. Add it to `anyModalOpen` and `closeModals`, close it when the project changes, and handle Escape in `handleBoardKeydown`
4. **Unsent text** lives outside the component, keyed by question id, and is dropped once sent
5. **Answer and Reopen** call #450's bridge methods, then update that question from what they return
6. **Copy:** same pattern as `copyNewText` in `PromptProposals.vue`
7. **Docs:** `feature-map.md`, sections 3.1 and a new one for the view

### Watch out for
- **The app skips refreshes while a field has focus** (`refreshUnlessTyping` in `src/App.vue`). That protects the text, but the list can be out of date while typing. The store's reply to Send decides, never the list on screen
- **The app doesn't see its own writes as outside changes** (`PRAGMA data_version` only moves for other connections). When the user moves a ticket in the app, the database marks its questions over, and the count must still update. Test this case by name
- **Orchestrator tabs are found by title, not session id.** After a restart, Go to tab can open the newer orchestrator of the same lane. That is fine for looking; the answer itself goes by session id
- Two lanes with the same name share a tab title, as in Open Tab
- Never use `v-html`

## Acceptance criteria
These replace the ticket's list for this pull request. The rest moved to #450 and #451.
- [ ] The view lists every open question of the board, from ticket agents, lane orchestrators and the Lead, with who asked, ticket, lane and age
- [ ] Another board's questions never show, and don't count
- [ ] The count is right after a question is asked from outside, answered, reopened, and marked over by a move made in the app and by `sqlite3`
- [ ] The count is visible at 960px width
- [ ] An answer with quotes, line breaks, `$(...)`, backticks and leading spaces reads back from the store exactly as typed, and Copy gives the same text
- [ ] An answered question shows "Not delivered yet" until it is confirmed in the store, then "Delivered"
- [ ] When someone else answered first, the user is told, sees the answer that counts, and keeps their own text
- [ ] A failed send keeps the text and can be tried again
- [ ] Unsent text survives closing the view, opening a ticket and an outside change
- [ ] A question marked over can be reopened and answered
- [ ] Go to tab opens the tab of the session that asked, and isn't offered after the ticket got another run
- [ ] A question whose ticket was deleted doesn't break the view
- [ ] Works on SQLite and on the API backend
- [ ] The view works with the keyboard alone, and a sent answer or an error is announced to screen readers

## Out of scope
Besides the ticket's list:
- Storing questions, marking them over, and the first answer winning (#450)
- Agents asking, waiting and confirming, and passing on undelivered answers (#451)
- Marking an answer as delivered by hand: only the agent knows it got it
- Changing or deleting a sent answer, or withdrawing a question for the agent
- A list across all boards, or a count on the Dashboard
- Search, filters and answering several questions at once

## Decisions
By the PRD agent, 2026-12-30:
- **The count is open questions only.** An undelivered answer needs nothing from the user in most cases, so counting it would keep the number up for no reason
- **The control always shows, even at zero.** Ended questions have to stay readable
- **Enter adds a line.** An answer can't be taken back, so sending needs a deliberate key or click
- **No confirm step on Send.** The answer is on screen when the user sends it, and a step per question slows down a long list
- **Unsent text isn't saved to disk.** It would need storage of its own for text that is usually sent within minutes
- **Reopen starts nothing.** Moving tickets and starting agents stay with the lanes and start requests

## Design
Needed: a new view, a count in the title strip and an answer field. For Design to settle:
- Where the control sits, and how its count stays visible in a narrow window
- Modal or side panel, and how a long question or answer is shown
- Wording and look of the states above, including the note that a sent answer is final
- Where focus goes after Send, Reopen and closing the view

## Branch / worktree
- Branch: `t402-answer-open-questions`
- Worktree: `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t402`
- Holds only this PRD and query log entries. No code yet
