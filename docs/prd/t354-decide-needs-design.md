# PRD — Ticket #354: decide "needs Design" by rule

## What we're building
One rule in the PRD lane that decides whether a ticket goes to Design, and a `## Design` section on the ticket that records the decision. Settings and prompt text only: no app code, database field or card badge.

## Who it's for
- The board's owner, who keeps being asked the same question
- PRD agents, which get conflicting routing instructions today
- Design and In Development agents, which can see why a ticket reached them

## Problem
- Agents log "Does it need Design?" as an open question (#351, #352), and an open question stops the ticket
- The PRD lane gives four different routing instructions:
	- Rules: Design if the ticket "is a UI element or has a UX component", even when nothing visible changes
	- Lane prompt: Design "instead of the {{next_lane}}", which reads "Design instead of Design"
	- Lane prompt and prompt file: 'In Development' when there are no open questions
	- Prompt file: "In Development" when no PRD is required
- The app adds "If " before each rule, and the saved rules start with "If" too, so agents read "If If it is…"

## How it should work
1. The PRD agent asks: does this ticket add or change UI?
2. Yes → Design. No → In Development. A ticket with both UI and non-UI work goes to Design.
3. It writes the result on the ticket, whether or not a PRD was required.
4. It never logs this decision as an open question. If unsure, it picks Design.

UI is anything the user sees or interacts with in the app: layout, controls, visible text, styling, interaction.

- Counts as a change: adding, removing, moving, rewording or restyling any of it
- Does not count: a fix that makes existing UI work as already intended, or changes to agent prompts, docs, scripts or logs

| Ticket | Result | Why |
|---|---|---|
| #351 adding a published workflow | Not needed | An error stops appearing; no screen changes |
| #352 app crashed during release | Not needed | Dev script behaviour only |
| #354 this ticket | Not needed | Prompt and lane settings only |
| #356 standing answers | Needed | New place to edit a list |

Section format on the ticket:

```
## Design
Not needed. <one-line reason>
```

or `Needed. <one-line reason>`.

## Changes

### 1. Next Lane rules (`swim_lanes.next_lane_rules_json`, lane `prd`)
Keep this order. No leading "If": the app adds it.

```json
[{"rule":"it adds or changes UI (anything the user sees or interacts with in the app: layout, controls, visible text, styling, interaction)","laneId":"85cbe823-60ff-4ab2-9268-6e025800da00"},{"rule":"it does not add or change UI","laneId":"in-development"}]
```

### 2. Lane prompt (`swim_lanes.agent_prompt`, lane `prd`)
Replace the "Determine if the ticket needs design…" line with:

```
- Decide if the ticket needs Design with the Next Lane rules: adding, removing or changing anything the user sees or interacts with needs Design. A fix that makes existing UI work as already intended does not. If unsure, pick Design. Never log this as an open question.
- Write the decision on the ticket, even when no PRD is required, as a "## Design" section: "Needed" or "Not needed", plus a one-line reason.
```

Replace the "If there are no open questions move the ticket…" line with:

```
- If there are no open questions, move the ticket to the lane the Next Lane rules pick.
```

In the branch/worktree line, replace `the "In Development" swimlane` with `the next lane`. Leave the other lines alone.

### 3. Prompt file (`SwimlaneAgentPrompt/PRD/AgentPrompt.md`)
- First line becomes: `- Determine if a PRD is required for the feature. If it is not, skip the PRD steps, but still record the Design decision and follow the Next Lane rules.`
- Same replacements as the lane prompt for the "no open questions" and branch/worktree lines
- Do not repeat the Design lines here: the file is added after the lane prompt, so one copy is enough

## Applying it
- Changes 1 and 2 are live database writes, not part of the pull request. Back up first, write both in one transaction, then run `PRAGMA integrity_check`
- Change 3 ships in the pull request. The lane reads the file from the main checkout, so it takes effect once `main` is pulled there. Until then the old file still says "In Development", as it does today
- Agents already running keep the prompt they started with
- The board's workflow is linked to a published one. Republishing is the owner's choice; "Get update" before that would replace these edits with the published version

## Acceptance criteria
- [ ] A ticket with no UI change goes from PRD to In Development without an open question about Design
- [ ] A ticket with new or changed UI goes from PRD to Design without an open question about Design
- [ ] The decision and a one-line reason are on the ticket in a `## Design` section, also when no PRD was required
- [ ] The rules, lane prompt and prompt file give the same routing answer, and none of them names a fixed next lane outside the rules
- [ ] A launched PRD prompt reads "If it adds or changes UI", not "If If"

## How to check
- Read back the `prd` row: valid JSON, two rules in order, no "instead of the {{next_lane}}" and no "'In Development'" in the prompt
- After the file is on `main`, check the prompt of the next PRD agent, and that its ticket lands in the right lane with a `## Design` section
- No unit tests: no app code changes

## Out of scope
- Standing answers for other repeated questions (#356)
- Old lane names in prompts (#355)
- The same rules on other boards (P999-Web, Space-Tag-App, syzr)
- Changing the lane's default Next Lane (Design). One of the two rules always matches, so it is not used

## Design
Not needed. Only prompt text and lane settings change.

## Open questions
None
