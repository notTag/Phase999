# PRD — Ticket #397: Add a "Variables" section to settings

## What we're building
A **Variables** section in Settings → Board Settings: a list of key-value pairs for the board. `{{key}}` in a prompt or ticket description reaches the agent as the value.

## Who it's for
Anyone who writes prompts and tickets on a board and repeats the same text in them: a staging URL, a test command, a reviewer's name.

## Problem
Repeated text is typed into every prompt and ticket, and a change means finding every copy. The app fills its own `{{tokens}}` at launch, but users can't add any.

## How it should work

### Settings
| Situation | Result |
|---|---|
| No variables yet | An empty state explains the syntax, e.g. key `A`, value `Apple`: `{{A}}` becomes `Apple` |
| Add or edit | Key and value are saved together, only when both are valid |
| Delete | Removed at once, no confirmation, like Standing Answers. `{{key}}` then stays as typed in later prompts |
| Key is empty | Refused: a key is needed |
| Key has other characters | Refused: only letters (A-Z), digits and underscores |
| Key already used, ignoring case | Refused, naming the existing key |
| Key is a built-in name, ignoring case | Refused: the app already uses that name |
| Value is empty | Refused: `run {{A}}` would silently become `run ` |

- A refused entry stays on screen with its message, so it can be corrected. The saved list doesn't change.
- Values are one line. Spaces around keys and values are trimmed, and pasted line breaks become spaces.
- Fixed text says values are stored as plain text and sent to agents, so no passwords or API keys, and that changes reach agents started from now on.
- The ⓘ tips for the agent prompt and the orchestrator prompt list the board's variables with their values, after the built-in ones. With none, the tips read as today.

### Where `{{key}}` expands
| Text | The board's variables | Built-in tokens |
|---|---|---|
| Agent prompt, global agent rules, lane's agent file | Yes | As today |
| Orchestrator prompt, global orchestrator rules, lane's orchestrator file | Yes | As today |
| Ticket description | **New** | No, as today |
| Next Lane rules | **New** | No, as today |
| Standing answers | **New** | No, as today |
| Lead orchestrator prompt and its markdown file | **New** | No, as today |
| Ticket title, tab and session names, branch, lane names, text the app writes | No | As today |

Matching ignores case. Unknown names stay as typed. Saved text is never changed.

## Technical direction
1. **Data:** `BoardVariable { key: string; value: string }`, and `variables?: BoardVariable[]` on `ProjectBoard`, `TicketPromptContext` and `OrchestratorPromptContext`.
2. **Shared helpers** (`src/shared/`): one validator that returns the refusal message, used by the section and by the repository, and one `fillVariables(text, variables)` built on `fillTokens`. Built-in names come from `ORCHESTRATOR_PROMPT_TOKENS`, which already includes `NEXT_LANE_TOKENS`. Don't write a second list.
3. **Ticket agents** (`ticketAgentPrompt`): merge the variables into the existing `fillTokens` calls. Use `fillVariables` for the description, each Next Lane rule and each standing answer.
4. **Orchestrators:** the same merge in `filledSavedPrompt` and the file context in `orchestratorPrompt`. In `leadOrchestratorPrompt`, use `fillVariables` on the saved prompt, the file and the answers.
5. **Contexts:** `promptContextFor` (`stores/projects.ts`), `promptContext` (`boardContext.ts`) and `orchestratorPromptContext` each list their fields by hand. All three need `variables`, or manual runs and full auto handoffs will differ. Terminal, headless and remote runs share these builders.
6. **SQLite:** `projects.variables_json TEXT`, a JSON array in the shown order, in `ADDED_COLUMNS`. `SCHEMA_VERSION` stays 12. Follow `setStandingAnswers` through the repository, `storage.ts`, `apiStorage.ts`, IPC (`project:set-variables`), preload, `bridgeApi.ts`, `phase999Api.ts` and `webBridge.ts`.
7. **Go server:** the column in `schema.sql` and `testdata/sqlite-schema.sql`, a codec in `adapter/projects.go` that checks the shape, key format, duplicates and empty values, and the field in `adapter/state.go`.
8. **UI:** a section in `UiSettingsPanel.vue` after Standing Answers, and a `VariablesSettings.vue`. `PromptRulesEditor` edits single strings, so it doesn't fit pairs. Keep the draft handling from `StandingAnswersSettings.vue`: a valid unsaved edit is saved to the board it was typed on when the section closes.
9. **Docs:** `feature-map.md`. Its Standing Answers and Lead markdown file entries say tokens stay as typed, which is no longer true for variables.

### Watch out for
- **One pass per text.** Merge the variables and built-ins into one `fillTokens` call. Two passes would expand a `{{next_lane}}` typed inside a value.
- **Never fill the finished prompt.** It holds ticket titles, lane names and text the app wrote.
- **Built-ins win at launch.** The app may later add a token with a name someone already saved. Spread the built-ins last when merging.
- **Existing Postgres databases have no upgrade step.** `ensureSchema` creates tables or checks the version, nothing else, so a database already at version 12 would lack the column and saving would fail. After the version check, run `ALTER TABLE projects ADD COLUMN IF NOT EXISTS variables_json text COLLATE "C"`. Don't bump the version: the app and server refuse each other when versions differ.
- **Two "has any rules" checks hide the column.** The `COALESCE(...) IS NOT NULL` query in `stateRepository.ts` and `hasRules` in `state.go` skip boards with no rules. A board that has only variables must still load them.
- **`isAppWrittenAgentCopy` compares the unfilled file.** Keep it before the fill.
- **Agents that re-read a ticket from the tracker see `{{A}}`.** That includes orchestrators, which query descriptions. Accepted.

## Acceptance criteria
The ticket's list stands. In addition:
- [ ] An empty value is refused with a message
- [ ] A refused entry stays on screen and the saved list is unchanged
- [ ] The Lead orchestrator's markdown file expands variables too
- [ ] A value of `{{next_lane}}` reaches the agent as typed
- [ ] A ticket titled `{{A}}` keeps that title in the prompt, tab and session name
- [ ] A manual run and a full auto handoff of the same ticket expand the same variables
- [ ] A board with variables but no rules or standing answers still has them after a restart, in SQLite and Postgres
- [ ] A Postgres database created before this change can save variables
- [ ] With no variables, every prompt is the same as before
- [ ] Tests cover the validator, each row of the expansion table, and saving and loading in both stores

## Out of scope
As listed on the ticket, plus multi-line values, reordering variables and finding where a variable is used.

## Decisions
- **Empty values are refused** (PRD agent): a blank would quietly break the sentence or command around it.
- **Values are one line** (PRD agent): every example is, and longer text already has rules and markdown files.
- **The Lead's markdown file expands too** (PRD agent): it is part of the Lead prompt, and lane files expand.
- **Deleting needs no confirmation** (PRD agent): same as Standing Answers.
- **No Postgres version bump** (PRD agent): one nullable column can be added safely at startup.

## Design
Mock: `Design/t397-variables-settings.html`, on the app's real CSS, showing 8 frames. Attached to the ticket as "Design 1". Its "NEW CSS" block is the only new styling. Stitch timed out with no screen.

- **Where:** `🔤 Variables` in Settings → Board Settings, right after Standing Answers. Like the other board sections, it shows only when a board is open
- **Order on screen:** heading, hint, password warning, list, "+ Add variable", second hint
- **Text:**
	- Heading (eyebrow): "Variables"
	- Hint: "Text you reuse on this board. Write `{{key}}` in a ticket description, prompt, rule or standing answer, and agents get the value in its place. Ticket titles stay as typed."
	- Warning, first sentence bold: "Not for passwords or API keys. Values are stored as plain text and sent to agents."
	- Hint under the list: "Changes reach agents started from now on. Agents already running keep the values they started with."
	- Empty: "No variables yet. For example, with the key `A` and the value `Apple`, `{{A}}` in a prompt or ticket reaches the agent as `Apple`." The Key and Value headers are hidden
	- Placeholders in a new row, never saved: "e.g. staging_url" and "e.g. https://staging.example.com"
- **Rows:** Key, Value, ×. Reuse the Next Lane rules table's classes (`next-lane-rules`, `next-lane-rules-header`, `graph-rule next-lane-rule`, `graph-rule-delete`, `graph-rule-add`), with Key and Value at 2:3 in both header and rows. Both are one-line text areas that wrap and grow, so nothing is cut off at 480px. Keys are monospace. No drag handle
- **Saving:** on Enter, or when focus leaves the row. Moving between Key and Value in the same row neither saves nor shows a message. A new row left fully blank disappears
- **Adding:** "+ Add variable" puts focus in the new Key box. The button is hidden until that row is saved or removed
- **Refused:** red border on the box at fault and one message under the row, key problems first. The row keeps what was typed until it is valid or deleted. × on a refused new row only discards it. When the section closes, a refused entry is dropped and a valid one is saved

	| Problem | Message |
	|---|---|
	| Empty key | Not saved: enter a key. |
	| Other characters | Not saved: use only letters (A-Z), digits and underscores in the key. |
	| Duplicate | Not saved: this board already has the key `reviewer`. Case is ignored. |
	| Built-in name | Not saved: the app already uses the name `next_lane`. Pick another key. |
	| Empty value | Not saved: enter a value. |

- **Deleting:** no confirmation. Focus moves to "+ Add variable"
- **Accessibility:** boxes are named "Key N" and "Value N", × is "Delete variable `<key>`". The box at fault gets `aria-invalid` and `aria-describedby` pointing at its message, which has `role="alert"`
- **ⓘ tips:** after today's text, a blank line, "This board's variables:", then one `{{key}}: value` per line. With no variables nothing is added. `.tooltip-bubble` needs `overflow-wrap: anywhere`, or a long URL can leave the bubble
- **Vue:** a literal `{{key}}` in the template needs `v-pre`, or Vue evaluates it
- **Motion:** none added

Checked as a static mock in headless Chrome: Solarized Light and Dark, 688px and 480px wide. Not checked: the running app, high-contrast themes, keyboard use, tips on a board with many variables, error text contrast (it uses the app's existing error color).
