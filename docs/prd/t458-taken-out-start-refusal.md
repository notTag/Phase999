# PRD: Keep a ticket the user took out of the start queue from being restarted (#458)

Required: yes. It changes when agents start, and it saves data on the ticket in new cases.

This PRD is the spec. Where it differs from the ticket, the PRD wins.

Branch `t458-bug-an-orchestrator`, worktree `.worktrees/t458`.

## What we're building
When the user takes a ticket out of the start queue, the app saves that on the ticket as a start refusal, whatever queued its agent. Lane orchestrators are told not to ask for such a ticket.

## Who it's for
The user who runs Full auto or Auto Run with a lane orchestrator, and presses **Don't start** on a ticket.

## Problem it solves
Today only a start asked for by an orchestrator saves the refusal. A ticket queued by Full auto or Auto Run ends up with no run, no request and no refusal. To the orchestrator its agent looks missing, so it may ask the app to start it, which undoes what the user did.

## How it should work
1. The user presses **Don't start** on the ticket or in the launch queue view
2. The ticket leaves the queue, as now
3. The app saves `{ id, laneId, reason }` as the ticket's start refusal: a made-up id, the lane it waited in, and "The user took #N out of the start queue."
4. The lane orchestrator sees it in its ticket list and doesn't ask for the ticket, unless the user asks for it
5. A started run or a new start request clears it, as now

Nothing new shows in the app. No screen shows refusals.

## Cases

| Case | Result |
|---|---|
| Full auto ticket taken out | Refusal saved |
| Ticket queued by Auto Run taken out, terminal or headless | Refusal saved |
| Requested start taken out | Refusal saved once, with the request's own id, as now |
| Taken out in another window | The window that queued it gets the `removed` event and saves it, once |
| Taken out here: the `removed` event and the button's own answer both arrive | Saved once. The first one forgets the start, the second finds none |
| **Don't start** when the ticket is already starting | Stays, notice "#N is already starting.", nothing saved |
| ▶ Run or Resume on a waiting ticket, here or in another window | Nothing saved |
| Script run taken out, terminal or headless | Nothing saved: orchestrators can't request starts in a script lane |
| Ticket left the lane or was deleted before it was taken out | Nothing saved |
| Full auto or Auto Run start dropped for another reason (moved, held, Full auto off, newer run, restored) | Nothing saved, as now |
| A start request is already waiting on the ticket | Nothing saved: the newer request wins, as now |
| Ticket had an older refusal | Replaced |
| Saving fails | The existing error "Couldn't save why no agent started for #N: …". The ticket is out of the queue anyway |
| Ticket moves to another lane | The refusal stays but names the old lane, so the orchestrator there ignores it, as now |
| Ticket comes back to the lane later | The refusal counts again until a run starts. Full auto still starts it on arrival: the refusal stops orchestrators, not the app |
| Queued again by the user and still waiting | The refusal stays until the run starts. The orchestrator doesn't ask for a waiting ticket either way |
| The user asks the orchestrator for the ticket | It may ask the app. The request clears the refusal |
| The Lead orchestrator asks, passing on the user's request | Same |
| The Lead orchestrator asks without saying whether the user did | The lane orchestrator asks it first |
| The Lead orchestrator asks on its own | The lane orchestrator doesn't ask the app, and says why |
| Remote or headless orchestrator, script lane, Release lane | No change: these get no start request rules |
| Orchestrator opened before the update | Keeps its old prompt until it is opened again |

## Decisions
- **Save in `forgetTakenOut`, not in each launch path.** Both ways out and both launch paths go through it. `onDropped` keeps meaning "this start was requested", so `startableTicket` and the other drop reasons don't change
- **Reuse `store.refuseRequestedStart` with a made-up request.** It already checks the lane, saves, and reports a failed save
- **No schema change, no new field**: a refusal is stored, listed and cleared already
- **Scripts are left out**: the ticket asks for agent starts only
- **Don't clear the refusal when the ticket joins the queue again.** It would add a write for no gain: a waiting ticket isn't asked for anyway
- **The 15-minute text in the queue section stays.** It is also sent to orchestrators without the start request section, which can't see refusals. The new rule says what a saved refusal means for a ticket reported as waiting, so the two agree
- **The Lead orchestrator counts only when it passes on the user's request**, or an agent could still undo what the user did
- **A Lead that doesn't say who asked is asked back** (code review): the Lead prompt doesn't tell it to name the user, so a request from the user could be turned down
- **A start queued again and then lost keeps the old refusal** (code review): for example, its window closes before its turn. The orchestrator then reports the ticket instead of asking for it, so the user can still start it. Accepted: clearing it on every join needs a new write path

## Execution plan

### 1. Save the refusal: `src/stores/startQueue.ts`
In `forgetTakenOut`, after the existing ticket check:
- `queued.onDropped` exists → call it with the reason, as now
- else, if it isn't a script start → `void store.refuseRequestedStart(queued.projectPath, { ticket: waitingTicket, startRequest: { id: crypto.randomUUID(), laneId: queued.laneId } }, reason)`

A script start is one whose `entry` has a `scriptTabTitle` or a `scriptRunId`. Give that check a name. Leave `agentRuns.ts` and `startRequests.ts` alone.

### 2. Tell the orchestrator: `src/shared/orchestrator.ts`
Add one rule to `startRequestSection`, right after `store.restoredRule`, built like `restoredTicketsRule`: one function that takes the field name, `start_refusal_json` for SQL and `startRefusal` for the CLI. Text:

> Taken out by the user: a ticket whose `<field>` names this lane and says the user took it out of the start queue has no agent on purpose. Never ask for it unless the user asked you to start it, or the Lead orchestrator says the user did. Full auto, following it, or the Lead orchestrator asking on its own is not a reason. If the Lead orchestrator asks without saying whether the user did, tell it the user took the ticket out and ask it. If you reported it as "waiting to start", report that the user took it out instead, unless it was queued again since.

### 3. Docs: `feature-map.md`, "Start requests"
- "Refused with a saved reason": taking a ticket out of the queue saves a refusal for every queued agent start. The other drop reasons save one only for requested starts. Script runs save none
- "Asked for by lane orchestrators": add the new rule

### 4. Tests
- `src/stores/startQueue.test.ts`: a Full auto and an Auto Run ticket taken out with the button and with the `removed` event save one refusal each, with a filled id, the lane and the reason. Saved once when both arrive. None for run by hand, "already starting", a script start, a ticket that left the lane, or a start dropped at its turn (held, Full auto off, newer run)
- `src/stores/headlessStartQueue.test.ts`: extend "never starts a ticket taken out with Don't start" with the saved refusal. A headless script saves none
- `src/stores/startRequests.test.ts`: the existing requested-start tests stay green. Add that the refusal keeps the request's id
- `src/shared/orchestrator.test.ts`: the rule is in the SQL and the CLI prompt with the right field name, and absent where the section is absent
- These suites mock the API. Where `saveStartRefusal` isn't mocked, add it, or the failed save sets `store.error`

Clearing on a run and on a request is covered by `src/shared/startRequests.test.ts` and `electron/storage/startRequests.test.ts`.

### 5. Check in the running app
`bun run test-app --ticket 458 --no-agents`, and close it after. Queue more Full auto tickets than the limit, take one out on the card and one in the launch queue view, and read `start_refusal_json` of both. If `--no-agents` keeps tickets from waiting in the queue, say so in the PR and rely on the tests.

## Design
Not needed: nothing the user sees or interacts with changes.

## Open questions
None.
