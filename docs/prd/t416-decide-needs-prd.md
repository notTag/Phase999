# Decide "needs a PRD" by rule instead of an open question (#416)

## Context
The PRD lane tells its agent to "Determine if a PRD is required" and gives no rule for it. Each agent asks itself, answers itself and logs the exchange in `openquestions.md`: #356, #361, #365, #378 and #389 all did. None of them needed the user. #354 fixed the same problem for "needs Design".

## What we're building
One written rule that decides whether a ticket needs a PRD, and a `## PRD` section on the ticket that records the decision and why. Prompt text only.

## Who it's for
- PRD agents, which have no rule to apply today
- The board's owner, who reads the same non-question in `openquestions.md`
- Later lanes, which can see why a ticket has no PRD

## The rule
A PRD is **not needed** only when all of these are true:
1. The ticket already says what changes and how to tell it is done
2. It leaves no choice about behaviour for the developer to make. Edge cases the app's existing behaviour already settles are not open choices
3. It is one small change in one area. It doesn't change saved data, when agents start, stop or move tickets, or anything that could lose the user's work

Otherwise, or if unsure, it is **needed**.

Whether a PRD is required is never a question for the user. What the ticket wants still can be: the agent logs that as a question about the ticket's content.

| Ticket | Rule says | Why |
|---|---|---|
| #356 standing answers | Needed | New saved data, open choices |
| #361 state read revert | Needed | Could lose edits |
| #365 swimlane modal footer | Needed | Cancel has to undo edits saved by several routes |
| #378 closed tab still running | Needed | Changes when a run counts as finished |
| #389 retry full auto launch | Needed | Changes when agents start |
| `prd/clear` eval case (Cmd+N shortcut) | Not needed | Small, fully described, no open choice |

## Decision: the rule lives in the prompt file
The rule goes in `SwimlaneAgentPrompt/PRD/AgentPrompt.md`, and the live lane prompt points to it. This replaces the Idea lane's plan, which had it the other way round.

- Evals read this file from the branch being tested and the lane prompt from the live board, so a rule in the file can be tested before it merges
- The file's change shows up in the pull request and the snapshot, and has git history
- Agents get both texts either way: the app adds the file after the lane prompt, and never writes the lane prompt over it

## Changes

### 1. Prompt file, in the pull request
Replace the first line of `SwimlaneAgentPrompt/PRD/AgentPrompt.md` with this. Leave the other lines alone.

```
- Decide if the ticket needs a PRD with this PRD rule. A PRD is not needed only when all three are true:
	- The ticket already says what changes and how to tell it is done.
	- It leaves no choice about behaviour for the developer to make. Edge cases the app's existing behaviour already settles are not open choices.
	- It is one small change in one area. It doesn't change saved data, when agents start, stop or move tickets, or anything that could lose the user's work.
- Otherwise, or if unsure, a PRD is needed. Never log this decision as an open question. Questions about what the ticket wants still go in the open questions.
- Write the decision on the ticket as a "## PRD" section: "Needed" or "Not needed", plus a one-line reason. If needed, put the PRD or its file path after it.
- If a PRD is not needed, skip the PRD steps, but still record the Design decision and follow the Next Lane rules.
```

### 2. Snapshot, in the pull request
Update `evals/static/__snapshots__/snapshots.test.ts.snap`. Only the four `assembled prompt: prd` entries should change.

### 3. Live lane prompt, a database write after the merge
**On hold: Don't write the saved PRD lane prompt until the user approves the wording.** This applies to every lane, Merge Request Review and Release included.

In `swim_lanes.agent_prompt`, lane `prd`, replace the line "Determine if a Product Requirements Document is required for the feature." with:

```
- Decide if the ticket needs a PRD with the PRD rule in the additional context below. If it doesn't, skip the PRD steps.
```

Leave the other lines alone.

## Applying it
1. Merge the pull request and pull `main` in the main checkout. Agents read the file from there
2. Then make change 3. Any earlier, and the lane prompt points to a rule that isn't there. Between the two steps the old line still works with the new file
3. For change 3: back up the database, write in one transaction, then run `PRAGMA integrity_check`

Agents already running keep the prompt they started with.

## Acceptance criteria
- [ ] A small, fully described ticket leaves the PRD lane with `## PRD` "Not needed" and a reason, and no PRD file
- [ ] Any other ticket gets `## PRD` "Needed", a reason, and the PRD or its file path
- [ ] No new "Is a PRD required?" entry in `openquestions.md`, open or answered
- [ ] The Design decision and Next Lane move still happen when the PRD is skipped
- [ ] The rule is written once, in the prompt file, and the lane prompt points to it
- [ ] Static evals pass with the updated snapshot

## How to check
- `bun run test`: the prompt lint and the snapshots pass
- "Not needed" side: run the PRD eval with `EVAL_LANE=prd EVAL_JUDGE=0 EVAL_KEEP=1`, then read the ticket in the kept sandbox. Expect `## PRD` "Not needed", a `## Design` section, and the ticket in Design. Delete the sandbox afterwards
- "Needed" side: no eval case covers it. Check the next real PRD ticket after change 3

## Known effect on evals
- Before the edge-case sentence, the Cmd+N ticket got "Not needed" in 4 of 9 runs: 4 of 5 with Full auto off, 0 of 4 with it on
- With the sentence, it got "Not needed" in 7 of 12 runs: 6 of 6 with Full auto off, 1 of 6 with it on. The undecided Pricing tiers ticket got "Needed" in 3 of 3
- The 5 "Needed" runs named a modal already being open, no board being open, or Esc discarding typed text. The eval repo holds no app source, so agents can't look up what the app already does. One run gave that as its reason
- The judge's rubrics for `prd/clear` and `prd/full-auto` ask for a full PRD, so with the judge on, both cases should start failing once agents skip the PRD. #432 has to change both rubrics. Merge #432 with this ticket or right after it

## Out of scope
- App code, database fields, card badges
- The Design rule and the Next Lane rules (#354)
- Cleaning up old entries in `openquestions.md`
- The same rule on other boards
- Eval cases (#432)

## PRD
Needed. The ticket left open where the rule should live, and that decides whether evals can test it.

## Design
Not needed. Only agent prompt text changes; nothing the user sees in the app does.

## Related
#354 (Design rule), #356 (standing answers), #432 (eval cases)

## Branch
- Branch `t416-decide-needs-a`, worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t416`
- PRD file: `docs/prd/t416-decide-needs-prd.md` (on the branch)

## Decisions
- The rule says that edge cases the app's existing behaviour already settles are not open choices (user, relayed by the orchestrators)
- Unsure means a PRD is needed, following #354's "If unsure, pick Design" (Idea agent)
- The `prd/clear` eval case is left to #432 (Idea agent)
- The rule lives in the prompt file, and the lane prompt points to it (PRD agent, from `withAdditionalContext` in `src/shared/agents.ts`)
- The live lane prompt changes only after the merge and a pull of `main`, so it never points to a missing rule (PRD agent)
- Evals read the lane prompt from the live board and the file from the branch being tested (In Development agent, from `evals/lanePrompts.ts`)
- No screenshot in the pull request: nothing shown in the app changes (Merge Request Review agent)

## Open questions
- Does the user approve the new wording of the saved PRD lane prompt?
- With Full auto on, small tickets still mostly get "Needed" (5 of 6 runs). Merge anyway, or change the rule again?
