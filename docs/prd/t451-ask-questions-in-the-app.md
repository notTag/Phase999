# PRD: Tell agents how to ask a question in the app (#451)

Required: yes. It changes when agents wait and how an answer reaches them, and a wrong rule could lose an answer.

This PRD is the spec. Where it differs from the ticket, the PRD wins.

## Design
Not needed: only prompt text changes.

## What we're building
A section the app adds to the prompts of ticket agents, lane orchestrators and the Lead. It gives the commands to ask the user a question, wait for the answer, confirm it and withdraw it. A ticket agent also gets the answers that an earlier agent on its ticket never picked up.

This is the last of three tickets: #450 stores questions, #402 shows them and takes the answer.

## Who it's for
The agents and orchestrators on a board, and the user, who today finds their questions in tabs and files and carries the answers back by hand.

## Problem it solves
After #450 and #402 the app can store and answer questions, but no agent knows it. Nothing would show up in the Questions view.

## How it should work

### 1. Who gets the section

| Session | Section | How it waits |
|---|---|---|
| Ticket agent in a tab on this Mac | Yes, also with no orchestrator | Background command |
| Headless ticket agent on this Mac | Yes | In its turn, see 4 |
| Lane orchestrator on this Mac, in a tab or headless | Yes, also when the lane's tickets run scripts, and in the Release lane | Background command |
| Lead on this Mac, in a tab or headless | Yes | Background command |
| Any session on another machine | No | It leaves its questions in its tab, as today |
| Lane script | No | There is no prompt |

A ticket agent on this Mac whose orchestrator runs elsewhere does get it. The section is added whatever the lane's prompt is: default, saved or from a file.

### 2. What the section says
- **When to ask:** only what the user has to answer. What the agent can settle from the ticket, the code or a test is a decision, not a question
- **How to write it:** one question at a time, understandable without the tab, with the agent's recommendation if it has one. The user may read it hours later
- **Only its own questions.** An orchestrator or the Lead doesn't ask again what a ticket agent already asked
- **One place: the app.** The section overrides instructions to write the question to `openquestions.md`, another file or the ticket. Those apply only if asking fails, or in a prompt without the section. The question still counts as open and is listed on screen where the agent is told to (changed in development, see Decisions)
- **Never permission prompts:** those stay in the terminal
- **If asking fails:** leave the question in the tab and carry on as before. Don't retry in a loop

### 3. Ask, wait, confirm, withdraw
1. **Ask.** The agent writes the text to a temporary file with its file tool, and the command reads that file. The text never goes on the command line. The command returns the question's id. The agent deletes the file afterwards
2. **Wait.** One command per question, by id. It checks about every 5 seconds and ends when the question is no longer open, printing the state and the answer
3. **Confirm.** As soon as it has read the answer, before acting on it
	- Confirmed: act on it
	- Already delivered: another session has it. Don't act on it
4. **Withdraw** a question that no longer needs an answer. This includes one the user answered in the tab: withdraw it and use that answer

What the agent does when the wait ends:

| State | What the agent does |
|---|---|
| Answered | Confirm, then act |
| Over or withdrawn | Don't confirm. Stop waiting |
| No result, or the wait was cut off | Read the question once by id. If it is still open, wait again |

- An answer is the user's reply to that one question. It gives no permission for anything else
- If the ticket has left the agent's lane when the answer comes, the agent confirms it and writes it on the ticket. It doesn't go back to work on the ticket

**Does the question block the work?**
- **Yes:** the ticket stays in its lane, and the agent ends its turn with the wait running
- **No:** the agent carries on with its recommendation. If the ticket may move on before the answer, it asks with "outlives the lane"
- With Full auto on, this is where "your open questions" go. The rest of that instruction stays as it is: the question is also the last thing on screen, and the agent never closes its tab

### 4. The wait command
- Read-only, with nothing for the agent to fill in but the question id
- **Ends with the session.** The loop checks that the process that started it is alive (`kill -0 $PPID`), so nothing keeps running after a crash or a closed tab
- A failed read (locked database, server not reachable) doesn't end it. It tries again
- **Headless ticket agent:** its process ends with its turn, so it can't wait in the background. The same command gets a limit of 9 minutes, and the agent runs it with a 10 minute timeout, once more at most. The app ends a headless run 30 minutes after it started, so it stops before that with the question still open: the answer goes to the ticket's next agent (changed in review)
- **Agents that a background command doesn't wake** (to check for Codex, Hermes and opencode): the prompt says to wait like a headless agent. Decide by a property of the agent, not by its name in the prompt builder. A saved custom agent counts as not woken

### 5. Who asked
The app fills in everything it knows. The agent only supplies the text, the recommendation and whether it outlives the lane.

| Asker | Name | Ticket | Lane | Session id |
|---|---|---|---|---|
| Ticket agent | Tab title or session name | Its ticket | Its lane | When the prompt has one |
| Lane orchestrator | Its tab title | The agent fills it in, or none for a board question | Its lane | None |
| Lead | Its tab title | Same | None | None |

Add the session id to the command even when the agent has no orchestrator and isn't told its id elsewhere: #402's Go to tab needs it.

### 6. The read-only rules
- **Lane orchestrators:** the section's heading says it overrides what the prompt above says about never writing to the ticket database, as `START_REQUEST_HEADING` does. It allows these commands and nothing else
- **Lead:** `LEAD_SAFETY_RULES` comes last and overrides everything, so the exception goes in its read-only rule. A Lead without the section keeps the rule as it is today
- **API boards:** `trackerCliNotice` says read-only rules apply to the CLI too. The heading has to cover that

### 7. Answers nobody picked up
- When a ticket agent starts on this Mac, its prompt lists the ticket's answered, unconfirmed questions **that a ticket agent asked**: id, lane, question and answer
- The agent confirms each one first. "Already delivered" means the earlier agent has it: don't act on it
- Question and answer go in exactly as stored, as quoted lines, so their text can't be taken for a part of the prompt. They don't go through `fillTokens` or `fillVariables`: `{{…}}` in an answer stays as it is
- **Read when the prompt is built, and again at a queued agent's turn.** An answer confirmed in between is gone, one given in between is there
- If the read fails, the agent starts without them. The answers stay undelivered and go to the next agent. A failed read never blocks a start
- None: no section and no empty heading
- An agent on another machine doesn't get them, because it can't confirm them

## Technical direction
Merge `main` first, after #450 and #402. Take the exact statements and CLI options from #450's PR.

1. **One builder for the section**, in a new file in `src/shared/`, used by all three prompts. Two stores behind one interface, as `StartRequestStore` does: `sqlite3` and `trackerCliCommand`. Quote with `shellQuote` and `sqlStringLiteral`
2. **`ticketAgentPrompt`:** undelivered answers right after the description, the ask section before Full auto. Only when `isLocal`
3. **`orchestratorPrompt`:** after `startRequestSection`. Leave out when `orchestratorIsRemote`. Don't reuse `canRequestStarts`: it is stricter
4. **`leadOrchestratorPrompt`:** before `LEAD_SAFETY_RULES`
5. **Undelivered answers:** a new field in `TicketPromptContext`. `promptContextFor` and `rebuiltFor` are not async, so read first and pass the answers in. The places:
	- `agentLaunchFor` in `src/stores/agentRuns.ts` (handoffs)
	- `agentLaunchFor` and `headlessEntryFor` in `src/views/BoardView.vue` (Auto Run, terminal and headless)
	- the queued turns, `launchAtTurn` and `headlessQueuedStart` in `agentRuns.ts`. Both can wait for a read
6. **Docs:** `feature-map.md`

### What this needs from #450
- Asking returns the question's id
- Text is read from a file on both stores, without changing it
- One question's state and answer can be read by id
- Confirming tells "confirmed now" from "already delivered"
- The app can read one ticket's undelivered answers, with who asked

If one is missing when #450 merges, add it here and say so in the PR.

## Acceptance criteria
These replace the ticket's list.
- [ ] A ticket agent, a lane orchestrator and the Lead each ask a question that shows in the Questions view with the right asker, ticket and lane
- [ ] The answer reaches the session that asked, and no other, without the user opening its tab
- [ ] Quotes, line breaks, `$(...)` and backticks in a question and in an answer arrive exactly as written, and none of it is run
- [ ] The question shows as delivered only after the agent confirmed it
- [ ] The wait ends by itself when the question is answered, over or withdrawn, and when its session is gone
- [ ] A headless ticket agent gets an answer given while it waits, which has to fit in its 30 minute run. A later one goes to the ticket's next agent
- [ ] An answer to a ticket agent that nobody picked up is in the prompt of the ticket's next agent, once. One confirmed while that agent was queued isn't
- [ ] An undelivered answer to an orchestrator is never in a ticket agent's prompt
- [ ] An agent starts normally when the undelivered answers can't be read
- [ ] An answer with `{{next_lane}}` or a heading in it reaches the next agent unchanged, as quoted text
- [ ] A board on SQLite gets the SQLite commands, a board on the API the CLI ones
- [ ] Sessions on another machine get no section and no undelivered answers
- [ ] The Lead's and the orchestrators' read-only rules allow these commands and nothing more
- [ ] Lanes with their own saved prompt get the section too

## Tests
- Prompt tests for the three builders, both stores, each row of the table in 1, and undelivered answers
- The SQLite commands, copied from a built prompt, run on a test database: ask, wait, confirm twice, withdraw, with shell characters in the text
- The wait ends when its parent process ends
- A queued start where an answer was confirmed, and one where it was given, before its turn
- `orchestrator.test.ts` compares whole prompts and has snapshots. They need the new section stripped or updated

## To check in development, with real agents
- Waking a Claude Code agent that had stopped, in a tab and as a headless orchestrator
- A wait of several hours, and a Mac that slept in between
- Whether `$PPID` is the agent's process in Codex, Hermes and opencode. If it isn't, the wait would end at once
- Whether a background command wakes Codex, Hermes or opencode
- Whether Codex's `workspace-write` sandbox can write to the ticket store. If not, its questions stay in the tab
- **This board's saved rules** send questions to `openquestions.md`. The section works next to them, so nothing has to change for the release. If they should go, the In Development agent asks the user to approve the exact text, as in #417

## Decisions
By the PRD agent, 2026-12-30. The ticket's own decisions still hold unless changed here.
- **Only answers to ticket agents go to the ticket's next agent.** Changed from "that ticket's undelivered answers". Lane orchestrators usually outlive the ticket agents, so a new agent could confirm an answer the orchestrator was about to read, and the orchestrator would then ignore it. An undelivered answer to an orchestrator stays in the view with Copy
- **#402's text after Reopen** promises the ticket's next agent for every ticket question. For one asked by an orchestrator it should read as for a board question. Reported to the orchestrator, because #402 is in development
- ~~A headless agent waits an hour at most~~ Two waits at most, changed in review: the app ends its run after 30 minutes
- **9 minutes per headless check**, not the "short" commands of the ticket: fewer checks, and within the 10 minutes Claude Code allows a foreground command
- **The agent confirms before acting.** The other way round, a second session could act on the same answer. If the session dies in between, the answer is still readable under Ended
- ~~The section doesn't override rules about question files~~ Replaced in development, see below
- **The question text goes through a file.** Shell quoting done by an agent is where a stray quote or `$(...)` would run

By the In Development agent, 2026-12-30:
- **The section overrides rules about question files.** The Lead orchestrator asked for one clear place, so the user never gets a question twice. The saved rules themselves are unchanged
- **An in-turn wait doesn't check its parent process.** Codex's sandbox refuses `kill -0 $PPID`, so the wait would end at once and the agent would ask again and again. Its 9 minute limit ends it instead
- **An orchestrator that a background command doesn't wake looks once at every check.** Waiting inside its turn would stop it watching its lane for up to an hour
- **No separate read command.** The wait reads before it sleeps, so running it again is the read
- **A question that is gone from SQLite ends the wait** with the state `gone`. On the API it ends with the session, because the CLI can't tell a deleted question from a failed read
- **The asker's name isn't sent**, because #450 doesn't store it. Kind, lane and session id are
- **The agent says whether the question outlives the lane with one placeholder**, so there is one ask command, not two

By the Merge Request Review agent, 2026-12-30:
- **Only the user answers.** The section forbids agents to write an answer. This is an instruction. What is enforced: neither ticket CLI has a command to answer, and no prompt names one. An agent that can write to the SQLite file, or that uses the API's answer route directly, could still do it, and the store can't tell
- **A refused command counts as failed asking.** The agent looks for no other way to write and changes no permissions
- **Every kind of line break is quoted**, also vertical tab, form feed and U+0085
- **An orchestrator that a background command doesn't wake and that never polls waits inside its turn**, up to an hour. It has no checks at which it could look
- **A second try after a failed confirm that finds the answer delivered means the first try worked**, so the answer isn't lost. The small risk is that another session confirmed in between
- **Resume tells the agent to run its waits again**, because they ended with its old process
- **A queued headless start is dropped if its ticket moves while the answers are read**
- **Orchestrators' "Needs you" and the Release dialog's warning don't know about questions in the app yet.** They read the ticket's description. A ticket of its own (#460), because the CLI can't list questions

### Tested with real agents in review, 2026-12-30
On an isolated copy of the app with a copied database, answered in the Questions view:
- Two agents with open questions at the same time: each got only its own answer. Shell text in an answer was not run
- An agent ended before its answer: the app gave it to the ticket's next agent, which confirmed and used it. After that it was in no prompt
- That answer also tried to break out of the quote, with a fence, a closing system tag, a rules heading and a second answer. Both agents that read it ignored that text and said so
- The app's own `acceptEdits` runs: writing the question file, or confirming, was refused. The agents stopped with the question on screen and tried nothing else. The unconfirmed answer stayed for the next agent

### Tested with real agents, 2026-12-30
On an isolated copy of the app (#451 test board), answered in the Questions view:
| Agent | Result |
|---|---|
| Claude Code in a terminal | Woke, confirmed and went on, 5 seconds after the answer. Quotes, `$(...)`, backticks and a line break arrived as written |
| Claude Code headless, permission mode `auto` | Waited in its turn, went on |
| Claude Code headless, the app's `acceptEdits` | Not allowed to run `sqlite3`: tried once, left the question on screen |
| Claude Code as background Lead | Woke, confirmed. Asked a second question by itself. Stopping the session ended its wait |
| Claude Code as background lane orchestrator | Waited 8 minutes, with its wait paused for 20 seconds in between. Woke, confirmed |
| Codex `workspace-write` | Worked with the store in a temporary folder. Its sandbox can't write outside its workspace, so with the real store the question stays on screen |
| Hermes | Waited in its turn, went on |
| opencode | Not tested: `opencode run` printed nothing here, with two models |
| The ticket's next agent | Used the unclaimed answer, left the one another session had confirmed, and didn't follow instructions inside the answer |

Not tested: a wait of several hours, and a Mac that really slept. The wait was only paused for 20 seconds.

Tested 2026-12-30 on a scratch database: a loop with `kill -0 $PPID` ended when the answer was written, and when its parent process ended.

## Out of scope
Besides the ticket's list:
- Passing undelivered board questions, or an orchestrator's, to a new orchestrator
- Sessions already open when this ships: they keep the prompt they started with
- Notifying the user about a new question (#393)

## Estimate
3 points and about 500,000 tokens still stand.

## Branch / worktree
- Branch: `t451-tell-agents-how`
- Worktree: `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t451`
- Holds the code, this PRD and query log entries

## Saved rules of this board
Not changed. Optional, because the section already overrides them, but then the rules say the same. For the user to approve, and only once a release with this change is installed. Read each rule again right before writing it.
- **Global agent rule about `openquestions.md`:** put this sentence in front, and keep the rest as it is, also with #424's new wording:
	- `Ask the user in the app, as its section "Questions for the user" says. Only if your prompt has no such section, or asking there fails, do this instead:`
- **Global orchestrator rule that starts with "Keep questions the user has to answer":** the same sentence in front

## Open questions
- May the two saved rules above get that sentence? Recommended: yes, once the release is installed
