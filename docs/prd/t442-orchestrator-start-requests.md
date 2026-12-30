# PRD — #442 Tell orchestrators how to request an agent start

Branch `t442-tell-orchestrators-how` · worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t442`

This PRD is the spec. Where it differs from the earlier text on the ticket, the PRD wins.

## Design
Not needed: only prompts change.

## What we're building
A section the app adds to every lane orchestrator's prompt. It lists the lane's tickets that have no agent, gives the command that asks the app to start one, and says when to use it and how to report the result.

## Who it's for
Lane orchestrators, and the user who today answers "start its agent from the app?" for them.

## Problem it solves
After #418 the app starts a ticket's agent when its orchestrator asks. Orchestrators don't know that, their prompts forbid writing to the ticket store, and their ticket query leaves out a ticket whose agent never started in the lane.

## How it should work

### 1. Where the section goes
- A new function next to `startQueueSection` in `src/shared/orchestrator.ts`, added in `orchestratorPrompt` right after it
- It is added whatever the lane's prompt is: the default, a saved one, or a prompt file. No new default prompt version
- Its heading says it comes from the app and overrides what the prompt above says about writing to the ticket database, about ignoring tickets that aren't listed, and about asking the user to start an agent

The section is left out when:

| Case | Why |
|---|---|
| The orchestrator runs on another machine (`orchestratorIsRemote`) | It can't reach the ticket store |
| The lane's tickets run scripts (`ticketsRunScripts`) | There is no agent to start |
| The lane has no agent work (`laneHasAgentWork`, counting agent prompt files) | There is no agent to start |
| Headless orchestrator (`HEADLESS_AUTO_RUN_ID`) | A requested start always opens a tab, and this orchestrator is told there are none |
| The lane closes tickets (`closesTicket`) | The app refuses every request there |

The Release lane (`RELEASE_LANE_ID`) gets a short rule instead of the section: never start a release, and never request an agent start in this lane.

An orchestrator on this Mac whose ticket agents run on another machine does get it.

The Lead's prompt is built separately and doesn't change.

### 2. The query: tickets with no agent here
One read-only query, separate from the main ticket query, whose filter stays as it is.
- **Lists:** open tickets in this lane whose last run isn't from this lane, plus any ticket in this lane that has a request or a refusal. The second part shows the result to orchestrators whose saved prompt has its own ticket query
- **Returns:** number, ticket id, title, Full auto, `waits_for_json`, `hold_lane_id`, the request, the refusal
- **SQLite:** compare with `IS NOT`, so a ticket that never ran anywhere is listed. Leave out tickets with `closed_at` set
- **API:** `ticket list --lane <lane> --fields …`, as `RELEASE_LANE_CLI_NOTE` does, adding `agentRun.laneId`. The prompt says which rows to ignore. The API has no `closedAt` field, so closed tickets can't be left out there

The main ticket state query also returns the request and the refusal, on both stores (`ticketStateWithWaits`, `cliTicketState`).

A listed ticket is not a followed ticket. It becomes one when its agent starts here, through the main query.

### 3. When to ask
All of these have to be true:
- the ticket is in this orchestrator's own lane
- it has no agent: it is in the list above with no run here, or it is followed and its tab is gone. "Unknown" is not gone
- it isn't held: repeat `heldTicketsRule`, because saved prompts may not have it
- it isn't "waiting to start", and has no request pending

And one of these:
- the ticket is followed
- Full auto is on for both the ticket and the lane. The app knows the lane's setting when it builds the section, so a lane with Full auto off leaves this reason out
- the user or the Lead asked for it

A ticket with Full auto off that never ran here may be parked on purpose, so it is only asked for when the user or the Lead says so.

Two cases to leave alone:
- A listed ticket that never left the queue in 15 minutes: `startQueueSection` still says to tell the user, who may have taken it out
- A followed ticket whose agent stopped with open questions: report the questions, don't restart it

### 4. The command
- One command per ticket, filled in with this lane's id. The orchestrator replaces only the ticket and, if #441 needs one, the request id
- **SQLite:** the `sqlite3` statement from #441's PR, unchanged. It clears the old refusal in the same `UPDATE`. It names the ticket by id and requires `lane_id` to be this lane
- **API:** #441's ticket CLI option, through `trackerCliCommand`
- The request is the only write allowed. Other write rules in the prompt still hold: it adds this exception and removes nothing
- It never starts a release. The text says that only the user starts one

### 5. After asking
Run the section's query once, about a minute later. This one check is allowed even when the lane doesn't poll.

| What it shows | What the orchestrator does |
|---|---|
| Not listed any more | The app accepted. Say the agent started once its new run shows, and follow the ticket |
| Listed with no request, no refusal and no run here | Accepted, waiting to start. Report it as that, and don't ask again |
| A refusal that an agent is already running or waiting to start | Nothing to report as needing the user |
| Any other refusal | Report the reason. Don't ask the user to start the agent. Don't ask again until the reason is gone |
| The request is still there | Report that it waits for the app, which may be closed. Don't write it again |

### 6. Prompt files
- `SwimlaneAgentPrompt/In-Dev-Env/AgentOrchestratorPrompt.md` and `SwimlaneAgentPrompt/PRD/AgentOrchestratorPrompt.md`: "Never write to the database" gets "except to request an agent start, as the app's section says"
- No other orchestrator prompt file in that folder forbids writes
- The board's live saved prompts are the user's own. Don't rewrite them

## Acceptance criteria
- [x] The prompt has the right command for SQLite and for the API, naming the ticket and the orchestrator's own lane
- [x] The command, copied from a built prompt and run on a test database, sets the request and clears an old refusal. It changes nothing for a ticket in another lane
- [x] It says to ask only for a ticket in its own lane with no agent, that isn't held or waiting to start
- [x] It says to read the refusal and report it, not to ask the user to start the agent, and not to repeat a refused request until the reason is gone
- [x] It says a request never starts a release
- [x] A ticket in the lane whose agent never started there is listed, on SQLite and on the API, including one that never ran anywhere
- [x] Listed tickets don't join the followed list before their agent starts
- [x] A ticket with Full auto off that never ran in the lane is not requested unless the user or the Lead asks
- [x] In a lane with Full auto off, a ticket's own Full auto is not given as a reason to ask
- [x] The main ticket state query returns the request and the refusal on both stores
- [x] A lane with its own saved prompt, without `{{ticket_state}}`, still gets the query, the command and the exception
- [x] No section for: a lane that runs scripts, closes tickets or has no agent work, a remote orchestrator, a headless orchestrator. The Release lane gets only the release rule
- [x] A lane whose only agent work is a prompt file gets the section
- [x] The Lead orchestrator's prompt stays read-only
- [x] The two prompt files name the exception
- [x] Run on a real board: an orchestrator starts a missing agent without asking the user, and passes on a refusal
- [x] Typecheck and tests pass

## Tests
In `src/shared/orchestrator.test.ts`:
- The section for SQLite and the API, and each case that leaves it out
- The SQLite query run against a test database: never ran, ran in another lane, ran here, held, closed, merged in Release, refused
- `withoutStartQueue` strips the queue section for tests that compare whole prompts. They need the new section stripped too
- Update the snapshots, and check that the headless one doesn't change apart from the two new columns, if it shows them

## Dependencies
- #441 names the fields and the CLI option. Don't write the command before it merges
- #418 acts on the request. The run on a real board needs it. Take the refusal wording for "already running" and "waiting to start" from its merged code
- Merge `main` into this branch after both

## Out of scope
- Storing the request (#441) and acting on it (#418)
- The old database path in the live saved prompts
- The Lead asking for starts itself. It messages the lane's orchestrator, as today
- Requests from headless orchestrators
- Orchestrators already open when this ships: they keep the prompt they started with

## Estimate
2 points and about 200,000 tokens still stand.

## Decisions
In Development lane, 2026-12-30:

- **The Release lane gets no request command.** Changed from the original PRD, which allowed it for tickets whose PR isn't merged. Settled by the In Development orchestrator: the user told the Lead on 2026-12-29 that only they start a release, by hand, and that "Release agents shouldn't start by themselves". To reverse it, remove the `RELEASE_LANE_ID` check in `startRequestSection`
- The section is left out by asking #418's own `laneStartRefusal`, so the prompt never offers a request the app always refuses. That adds lanes that close tickets to the list
- After asking, a ticket listed with no request and no refusal is "accepted, waiting to start": the app has claimed the request and the ticket is in the start queue. The first version of the table missed it
- A followed ticket leaves the list as soon as its request is accepted, because its old run is from this lane. So "not listed" means accepted, and the agent counts as started once its new run shows
- An agent that died within 3 minutes of its launch is refused as "already running" until then (#418). The prompt says so
- Checked in the running app on a copied database, in Ghostty, with a saved lane prompt that forbids writes, tells it to ignore unlisted tickets and to ask the user to start agents. The orchestrator requested a ticket that never ran (its agent started) and one on an unknown machine (it reported the refusal and didn't ask again). It left a parked ticket and a held one alone. The API, Warp and iTerm2 were checked in unit tests only (all three were run live in the review)
- The query also returns the lane of the last run, to tell a ticket that never ran here from one listed for its refusal

Merge Request Review lane, 2026-12-30:

- The list also returns the lane's current Full auto (`lane_full_auto`, or `lanes list` on the API), because the user can turn it off after the orchestrator opened. A lane with it off at launch still leaves the reason out
- "Not listed any more" can also mean the ticket left the lane, so the orchestrator reports a start only once the new run shows
- One check after a minute missed later results. A ticket still waiting is checked again after 5 and 15 minutes, and an agent that died within 3 minutes of its launch may be requested once more after that
- Not changed: a request ends the automatic retries of a failed Full auto launch. That is #418's design, and a failed request is reported
- A Full auto ticket the user takes out of the start queue leaves no trace, so an orchestrator can request it again. The app has to record it, so it is its own ticket

From the earlier lanes:

- The command goes in a section the app adds after every lane prompt, because five live prompts don't use `{{ticket_state}}` (Idea)
- The board's live saved prompts aren't rewritten: they are the user's own (Idea)
- Full auto has to be on for both the ticket and the lane to be a reason to ask, as in `isFullAuto` (Ticket Points)
- An orchestrator that doesn't poll runs the section's query once after asking (PRD)

## Open questions
None.
