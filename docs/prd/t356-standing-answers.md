# PRD — Ticket #356: standing answers

Branch `t356-standing-answers-stop`, worktree `.worktrees/t356`

- PRD required: yes. New board data, and a change to all three prompt builders
- Design required: yes. The list needs a place to be edited, so the next lane is Design

## What we're building
A list of standing answers on each board. Each entry is one line: a question or action, and the user's answer, e.g. `Delete merged local branches and worktrees: yes`. The app adds the list to every agent and orchestrator prompt it builds for that board.

## Who it's for
Anyone running ticket agents and orchestrators on a board, mostly with full auto on.

## Problem
Agents stop to ask for go-aheads that always get the same answer: delete the merged branch (#333), start review agents (#325, #327, #328, #330), start a release or file tickets (#345). Each one keeps a tab open until the user replies.

Global rules (#286) don't solve it:
- Agent and orchestrator rules are separate lists, so an answer for both is typed twice
- The Lead orchestrator gets neither list
- Nothing says that a rule answers a question the agent should then not ask

## How it should work

### The list
- One list per board. Switching workflow or changing lanes does not affect it
- Entries can be added, edited, deleted and reordered
- An entry is a single line. Line breaks become spaces, and blank entries are dropped on save
- It starts empty. The app never fills it in, because each entry is a permission only the user can give

### Section added to prompts
Exact text, with one bullet per entry in list order:

```
Standing answers (the user already decided these for this board):
- <entry>
- <entry>
Act on them without asking again, and don't list them as open questions. Each one covers only what it says: anything beyond it is still a question for the user. Other rules from the app, and newer instructions from the user, win over a standing answer.
```

- An empty list adds nothing, so prompts stay byte-for-byte the same as today
- Entries are inserted as typed. `{{tokens}}` and database paths inside them are not replaced

### Position in each prompt

| Prompt | Builder | Position |
|---|---|---|
| Ticket agent | `ticketAgentPrompt`, `src/shared/agents.ts` | After the Next Lane rules, before the full auto text and the remote notice |
| Lane orchestrator | `orchestratorPrompt`, `src/shared/orchestrator.ts` | Last, after the additional context file |
| Lead orchestrator | `leadOrchestratorPrompt`, `src/shared/orchestrator.ts` | After the polling step, before `LEAD_SAFETY_RULES`, which already say they override everything above |

The section goes in for terminal, headless, local and remote runs. The answers are in the prompt itself, so remote agents don't need the database.

### When edits apply
A saved edit applies to agents started after it. Running and resumed sessions keep the prompt they started with.

## Technical direction
- **Column:** `standing_answers_json TEXT` on `projects`, added to the column list in `electron/storage/schema.ts` beside `global_agent_rules_json`
- **Board field:** `standingAnswers?: string[]` on `ProjectBoard` (`src/shared/board.ts`), loaded with the global rules in `stateRepository.ts`. That query's `WHERE` skips boards with no global rules, so it must also match boards that only have standing answers
- **Saving:** `setStandingAnswers(projectPath, answers)`, following `setGlobalRules` through the repository, `ipcHandlers.ts`, `preload.cts`, `bridgeApi.ts`, `webBridge.ts`, `phase999Api.ts` and the projects store. Clean up entries in the repository method so every caller gets the same result
- **Section text:** one pure helper, `standingAnswersSection(answers)`, in `src/shared/moveRules.ts`, used by all three builders. Add it after tokens are filled, not through `withGlobalRules`
- **Passing the list in:**
	- Ticket agents have two context builders and both need it: `promptContext` in `boardContext.ts` (started by the user) and `promptContextFor` in `stores/projects.ts` (full auto handoffs)
	- Both orchestrator kinds get it from `orchestratorPromptContext`
- **Editor:** `PromptRulesEditor.vue` with `offers-global-rules` off already adds, edits, deletes and reorders. Its labels say "rule", so they need to be configurable
- **Docs:** add the new write to S39 and E19 in `docs/api/db-query-audit.md`, the new queries to `docs/dbQueryList.md`, and the feature to `feature-map.md`

## Acceptance criteria
- [ ] An entry can be added, edited, deleted and reordered, and is still there after a restart
- [ ] One entry appears in the ticket agent, lane orchestrator and Lead orchestrator prompts, at the positions above
- [ ] It appears whether the ticket agent was started by the user or by a full auto handoff, and on local, remote and headless runs
- [ ] With an empty list, all three prompts are identical to today's
- [ ] Another board's prompts never include this board's entries
- [ ] Switching workflow keeps the list
- [ ] A board with standing answers but no global rules loads its list
- [ ] `{{next_lane}}` typed in an entry reaches the prompt as typed
- [ ] Line breaks in an entry are saved as spaces, and blank entries are not saved
- [ ] In the Lead orchestrator prompt, the app's safety rules come after the standing answers

## Tests
- `moveRules.test.ts`: section text, empty list
- `agents.test.ts` and `orchestrator.test.ts`: position, empty list, literal tokens
- `stateRepository.test.ts`: save and load, clean-up, separate boards, workflow switch, a board with no global rules
- `projects.test.ts`: `promptContextFor` includes the list
- Existing prompt snapshots in `evals/static` pass unchanged

## Out of scope
- Filling the list from `openquestions.md` or an agent's reply
- Categories, expiry, or answers for one lane only
- A list shared by all boards
- Updating agents that are already running
- How an orchestrator starts a release (#345). A standing answer only gives the go-ahead
- Changing the agent CLI's own permission prompts. A standing answer is prompt text and can't approve those

## Design
Mock: `Design/t356-standing-answers.html`, on the app's real CSS, showing 6 states. Attached to the ticket as "Design 1". Its "NEW CSS" block is the only new styling. Stitch timed out with no screen.

- **Where:** a new section in Settings → Board Settings, `📌 Standing Answers`, right after Lead Orchestrator. It has its own section because the list reaches every agent, not only the Lead. Like the other board sections, it shows only when a board is open
- **Wiring:** `standingAnswers` in `SettingsSection` (`src/uiDemo.ts`) and `SECTION_GROUPS` (`UiSettingsPanel.vue`), a slot in `BoardView.vue`, and a new `src/components/board/StandingAnswersSettings.vue`
- **Order on screen:** heading, hint, list, "+ Add answer", second hint
- **Text:**
	- Heading (eyebrow): "Standing answers"
	- Hint: "Things you've already decided for this board. Every ticket agent, lane orchestrator and Lead orchestrator acts on them instead of asking you. Write the question or action, then your answer."
	- Hint under the list: "Changes reach agents started from now on. Agents already running keep the answers they started with."
	- Empty: "No standing answers yet. Agents ask you each time."
	- Placeholder in a new row: "e.g. Delete merged local branches and worktrees: yes". It is never saved
- **Rows:** `PromptRulesEditor.vue` with `offers-global-rules` off: ☰ to drag or move with the arrow keys, text box, × to delete. ☰ and × are 40px, the height of a one-line row. Long answers wrap and the row grows
- **Labels to make configurable:** "Reorder answer N", "Standing answer N", "Delete answer N", "New standing answer", "+ Add answer", the empty text and the placeholder. Defaults stay as they are today for the other three places that use the editor
- **Saving:** on Enter or when the box loses focus, as rules do today. Closing Settings mid-edit also saves, so the new component has to keep the editor's `draft` and save it on unmount, as `LeadOrchestratorSettings.vue` does
- **Line breaks:** the editor must turn them into spaces before it emits. It passes the list as one bulleted text, so a pasted `a` + line break + `- b` would otherwise come back as two answers. Cleaning up in the repository is too late for that
- **Delete:** no confirmation, same as rules
- **Motion:** none added

Checked as a static mock in headless Chrome: Solarized Light and Dark, 688px and 480px wide. Not checked: the running app, high-contrast themes, keyboard use.

## Open questions
None
