# PRD — #457 A requested agent start opens no orchestrator in Ghostty, iTerm2 or Warp

Branch `t457-bug-a-requested` · worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t457`

This PRD is the spec. Where it differs from the earlier text on the ticket, the PRD wins.

## Design
Not needed: no new or changed screen or text. The notices that already exist start to show in the right cases.

## What we're building
A second check for an open lane orchestrator, used only by a requested agent start (#418). When the tab titles don't show one, the app looks for the orchestrator's process, and remembers orchestrator tabs it has just opened.

## Who it's for
Anyone whose lane agents are started on request, by a lane orchestrator or from outside the app, with Ghostty, iTerm2 or Warp as the terminal.

## Problem it solves
In those terminals a missing tab title proves nothing, so the app opens no orchestrator and the agent runs with nobody watching it.

## How it should work

### 1. Order of the checks
Only for a requested start, in `autoRunLane` (`src/stores/agentRuns.ts`). The first "open" wins:

| Step | Result | What happens |
|---|---|---|
| Title check, as today | `alive` | Hand over, open nothing |
| This app opened that orchestrator tab under 30 seconds ago | `alive` | Hand over, open nothing |
| Process check | `alive` | Hand over, open nothing |
| Process check | `gone` | Open one |
| Process check | `unknown` | Use the title check's answer: `gone` opens one, `unknown` opens none and shows today's notice |

The process check also runs when the title check says `gone`. That covers an orchestrator open in another terminal than the lane's, or a retitled Terminal tab.

If the lane has no orchestrator to open (a script or none), nothing changes.

### 2. The process check
The process list is read once. The search is for the agent's `sessionNameArgs` directly followed by the whole orchestrator title.

| Process list | Answer |
|---|---|
| An agent's own process has the name words and the title | `alive` |
| An `ssh` process has `--name`, then only quotes, backslashes or spaces, then the title | `alive`: the tab to the other machine is open |
| Another process has the name words and the title | `unknown` |
| No match, and the lane's orchestrator agent has no `sessionNameArgs` (Codex, Hermes, opencode) | `unknown` |
| No match, and the lane's orchestrator is set to another machine (`lane.orchestratorHost`, else the board default `autoRunDefaults.orchestratorMachine`) | `unknown` |
| No match, and the title has an invisible character (`👩‍💻` has one): `ps` prints it as an escape | `unknown` |
| The list can't be read or is empty | `unknown` |
| No match otherwise | `gone` |

- **Agent's own process:** the first word with the file name of any agent's command decides which agent a process is, so `/opt/bin/claude` and `node /opt/bin/claude` count, and a Codex agent whose prompt quotes `claude --name <title>` doesn't. In an `ssh` command the search starts after `cd <folder> &&`. Only options with at most one value word each may stand before the match, so a shell wrapper that puts its own `--name <folder>` in front is still found. Other words there mean `unknown`, unless a session id or resume flag comes first: a ticket agent that quotes an orchestrator's command in its prompt doesn't count
- **Whole words:** compare word by word, as `sessionPids` does. The title ends at a word boundary, so another board's `electron-app#123abc` never matches. Split the title on whitespace the same way as the process line
- **All agents:** look for the name words of every agent that has them, not only the lane's current one. An orchestrator started before the lane switched agent is then still found
- The app's own launch shell quotes the title, so its words differ and it isn't a match

**The lane's headless orchestrator:** when no session is found, its saved run is checked too. Running means open, and a failed check means `unknown`.

### 3. UTF-8
`localPs` runs `ps` with `LC_ALL=en_US.UTF-8` on top of the app's environment. Without it `·` and any other non-ASCII letter in a lane or folder name print as `M-BM-7`, and nothing matches.

### 4. Tabs just opened
- `lane:auto-run` (`electron/ipcHandlers.ts`) remembers the title and time of an orchestrator tab once its launch succeeds, like `scriptTabOpenedAt`. Reuse the 30 seconds of `SCRIPT_TAB_START_MS`; rename it if it now serves both
- Every way of opening a lane orchestrator counts: requested, Full auto or ▶ Auto Run, on this Mac or another machine. The Lead doesn't
- A launch that failed isn't remembered
- The command of the last one opened is remembered until the app restarts. It tells whether that orchestrator shows its name, also when its agent was picked in the Auto Run dialog and isn't the lane's own
- A request that arrives during a launch is already deferred (`deferHandoffs`), so it runs after the tab is remembered

### 5. Notices
The texts stay as they are:
- Opened: "plus an orchestrator tab"
- Already open: "(handed to the lane orchestrator already open)"
- Can't tell: "(no orchestrator tab opened: couldn't check for an open one)"

## Execution plan
1. `electron/agentSessionKill.ts`: set the locale in `localPs`. Add a pure function that takes the process list, the title and the agents, and returns the answer from section 2. Add tests next to the `sessionLiveness` ones
2. `electron/ipcHandlers.ts`: remember opened orchestrator tabs. Add one read-only channel, for example `agent:orchestrator-alive`, with the title, the lane's orchestrator agent id and whether its machine is another one. Check the payload as its neighbours do. It answers from the memory first, then from the process list
3. Wire the channel where `agent:sessions-alive` is: `src/shared/bridgeApi.ts`, `electron/preload.cts`, `src/services/webBridge.ts` and the API service and its test fakes
4. `src/stores/agentRuns.ts`: `launchHandoffGroup` knows the lane's agent and machine settings, so pass them on through `StartQueueing`. `autoRunLane` uses the new check when `isRequested`. A failed call counts as `unknown`
5. `feature-map.md`: update the last line of the start requests section ("The ticket reports to the lane orchestrator already open…") and the channel list, if it has one
6. Live check in each of the four terminals on a test board and a test data folder, never the live board: with no orchestrator open, then with one. Use tab names with `#457` and close every test tab. A terminal that isn't installed or can't be driven is listed as not checked in the PR

## Cases

| # | Case | Expected |
|---|---|---|
| 1 | No orchestrator open, terminal running, each of the four terminals | Opens exactly one |
| 2 | Orchestrator open with its own title | Opens none, hands over |
| 3 | Orchestrator open, its tab retitled | Opens none, hands over |
| 4 | Warp, orchestrator open | Opens none, hands over |
| 5 | Same lane name on another board has its orchestrator open | Opens one for this board |
| 6 | A ticket agent names the orchestrator in its prompt | Doesn't count as open |
| 7 | A ticket agent's prompt has `--name <title>` in it | Doesn't count as open |
| 8 | Second request right after the first, process not started yet | Opens no second one |
| 9 | Second request while the first is launching | Deferred as today, then case 8 |
| 10 | Opening the orchestrator failed | Not remembered: the next request tries again |
| 11 | Codex, Hermes or opencode orchestrator, title not listed | Today's notice, opens none |
| 12 | Codex lane, second request within 30 seconds of ▶ Auto Run opening it | Hands over |
| 13 | Orchestrator on another machine, its ssh tab open | Hands over |
| 14 | Lane set to another machine, nothing found | The title check's answer, as today |
| 15 | Process list can't be read | The title check's answer, as today |
| 16 | App started with no UTF-8 locale | `·` still matches |
| 17 | Lane name with other non-ASCII letters, or folder name with spaces | Matches |
| 18 | Orchestrator's agent ended, tab gone or retitled | Opens one, after the 30 seconds |
| 19 | Orchestrator open in another terminal than the lane's | Hands over |
| 20 | Terminal not running, no process | Opens one, as today |
| 21 | Ordinary ▶ Auto Run or a Full auto move | No change |

## Known limits
- An orchestrator the user resumed by hand (`claude --resume …`) has no name in its process. If its tab title isn't listed either, a second one opens
- A shell wrapper that adds a name with spaces in front (a folder called `my app`) makes the check answer `unknown`, so none opens and the notice says so
- Renaming a lane changes the title, so an orchestrator opened under the old name isn't found. The title check has the same limit today
- An orchestrator tab closed within 30 seconds of opening still counts as open for the rest of that time
- The memory of opened tabs is lost when the app restarts. An orchestrator opened with Codex from the Auto Run dialog can then be doubled if the lane is set to Claude Code
- An emoji newer than the Mac's `ps` knows is printed as an escape, so an orchestrator with one in its title isn't found

## Acceptance criteria
- [x] In each of the four terminals, a requested start with no orchestrator open opens exactly one
- [x] In each of the four terminals, a requested start with the orchestrator open opens none and hands the ticket over, also when its tab was retitled
- [x] An orchestrator for the same lane name on another board doesn't count as open
- [x] Two requests in quick succession open one orchestrator
- [x] An agent without a session name, an orchestrator on another machine and an unreadable process list never read as "none open" because of the process check
- [x] Tests cover the process match, and a real `ps` run with `LC_ALL=C` in the app's environment that still prints `·`
- [x] Ordinary Auto Run and Full auto moves behave as before
- [x] `feature-map.md` describes the new check

## Out of scope
- One tab-matching rule per terminal: #387
- Using the check for ordinary Auto Run and Full auto moves
- Changing what `terminal:tabs-alive` answers: three other checks use it

## Decisions
- A separate channel, not a change to `terminal:tabs-alive`, because closing sessions and run checks read that one
- An orchestrator resumed by hand may be doubled. Reading "not found" as "can't tell" for its sake would keep the bug for everyone, and a second orchestrator can be closed
- Agents without a session name keep today's behavior and notice, as the ticket's default says
- No question for the user: the ticket states the wanted behavior, and the rest follows from it or from the code
- The ticket says the process list shows each orchestrator's full title. This lane didn't check that again, so confirm it in the live check
- In Development: the full title showed in the process list for test orchestrators opened in all four terminals. The user's own running orchestrators were not read again
- In Development: orchestrator tabs are remembered apart from script tabs, so a lane switched between a script and an agent can't mix up the two
- In Development: a process line with any agent's own first name flag decides for itself. So a ticket agent that quotes the command reads as "none", also when another agent uses the same flag
- In Development: a Terminal tab left open after its orchestrator ended still counts as open, because the title check answers first. That is as before
- In Merge Request Review: the real app showed a shell wrapper around `claude` that adds `--name <folder>` before the app's own, so the check read an open orchestrator as gone. Later name flags now count too, as long as only options stand before them
- In Merge Request Review: the code review found four more ways to double or miss an orchestrator: a prompt that quotes the command in an agent without names, an agent picked in the Auto Run dialog, a headless orchestrator, and characters `ps` escapes. All four are handled above

## Open questions
None.
