# PRD: #355 Agent prompts use a lane's current name

## What we're building
Prompts and docs name a lane by its current name plus its id. Names typed into this board's saved prompts and prompt files are replaced with the tokens the app already fills in.

## Who it's for
- The board owner, who renames lanes and expects agents to follow
- The orchestrator and ticket agents, which read lane names as instructions

## What it solves
The lane `in-dev` is now "Release", but its orchestrator is told it runs "In Dev Env", and Merge Request Review agents are told to move tickets there. Agents and people have to look up which lane is meant.

## Cause
The app's default orchestrator prompt already uses `{{lane_name}}` and `{{lane_id}}`. A saved prompt is sent as written apart from tokens, so a name typed into it survives a rename.

## How it should work
Orchestrator prompts name their own lane as `"{{lane_name}}" lane ({{lane_id}})`. Agent prompts name the destination as `"{{next_lane}}" ({{next_lane_id}})`. No new token.

### Saved prompts on this board (database)
Seen in the live database on 2026-12-28:

| Lane | Prompt | Typed-in text | Change |
|---|---|---|---|
| `in-dev` | orchestrator | "In Dev Env" | lane tokens |
| `in-pr` | orchestrator | "Merge Request" | lane tokens |
| `in-pr` | agent | Move the ticket to "In Dev Env" | next-lane tokens; Next Lane is `in-dev` |
| `in-development` | agent | step 5 names the Merge request lane | next-lane tokens; Next Lane is `in-pr` |
| `idea` | agent | status to 'PRD' | next-lane tokens; Next Lane is `prd` |
| `prd`, Design, `in-development`, `in-pr`, `in-dev` | orchestrator | "If the ticket is not in this Idea Swimlane then do not track it." | `{{lane_name}}` lane (`{{lane_id}}`) |

The last row is new since the Idea lane. Five lanes other than Idea carry that line, which tells their orchestrators to track the wrong lane. Use the tokens in the Idea lane's copy too.

Leave the `prd` agent's 'In Development' target alone: its Next Lane is Design, so the token would change where tickets go.

### Repo files
- `SwimlaneAgentPrompt/In-Dev-Env/AgentOrchestratorPrompt.md`, lines 1 and 26
- `SwimlaneAgentPrompt/Merge-Request/AgentOrchestratorPrompt.md`, line 1
- `SwimlaneAgentPrompt/Merge-Request/AgentPrompt.md`, line 29
- `SwimlaneAgentPrompt/Idea/AgentPrompt.md`
- `SwimlaneAgentPrompt/In-Development/AgentPrompt.md`, step 5 if it has the same text
- Any orchestrator file with the "this Idea Swimlane" line
- `feature-map.md` heading 3.13: "the Release lane (`in-dev`)"
- Eval snapshots: update the four `Move the ticket to "In Dev Env"` lines. The fixture lane really is named "In Dev Env", so its `Status:` lines stay

## Implementation notes
- Replace only the lane names. Don't copy a file over a saved prompt or the reverse: the `in-dev` pair differs (the saved prompt tells the agent to tag and move tickets, the file says a person starts the release).
- Back up the database with `.backup` first, match on `project_path` and lane `id`, write in one transaction, and run `PRAGMA integrity_check`. Log the queries in `docs/dbQueryList.md`.
- Running agents keep the prompt they started with. The change applies from the next launch.

Check before editing (not confirmed in this lane):
- Prompt files are also sent as "Additional context". Confirm tokens in that text are filled at launch. If not, an agent would see a raw `{{next_lane}}`; fill that text through the existing token code.
- `orchestrator_prompt_override` still holds "In Dev Env", "Merge Request" and "PRD" for these lanes. If the app still reads that column, make the same replacements there. If not, leave it.

## Acceptance criteria
- [ ] Renaming a lane changes the name in its built orchestrator prompt, including lanes with a saved prompt on this board
- [ ] The Merge Request Review, In Development and Idea agent prompts name the lane's current Next Lane and its id
- [ ] No orchestrator prompt on this board calls its own lane by another lane's name
- [ ] No built prompt contains an unfilled `{{…}}` lane token, including the "Additional context" text
- [ ] No built prompt on this board, prompt file or current doc says "In Dev Env" for a lane with another name
- [ ] A test builds an orchestrator prompt from a saved prompt, renames the lane, and finds the new name and the id
- [ ] Tests and evals pass with the updated snapshots

## Out of scope
- Renaming the `SwimlaneAgentPrompt/In-Dev-Env/` folder: lanes store that path
- History (`docs/prd/`, `docs/tickets/`, `docs/dbQueryList.md`, `Design/`) and fixtures whose lane is named "In Dev Env"
- Other boards' saved prompts
- Rewriting typed-in names automatically
- Other stale text in saved prompts, such as the old "Project Tracker" database path and the release steps that differ from the file. Worth its own ticket

## Design
Not needed. No screen, component or UX changes.

## Branch
- Branch: `t355-agent-prompts-should`
- Worktree: `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t355`

## Open questions
None
