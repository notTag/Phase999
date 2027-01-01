# PRD — Ticket #369: settings editors keep the newest text when saves overlap or fail

## What we're building
One shared helper for settings editors that hold their own copy of a saved text or list. It counts saves in progress and shows the stored value again after the last one. Three editors use it: Standing answers (moved over, same behavior), the Lead orchestrator prompt, and global rules.

## Who it's for
Anyone editing the Lead orchestrator prompt (Board Settings) or global rules (Lane settings, and the lane details in the Graph view).

## Problem
- Two quick edits: the first save lands after the second edit and the editor goes back to the older text. An edit made then saves that older text again
- A failed save leaves the edited text on screen as if it was stored
- Typing in the Lead orchestrator's Text view is lost when an earlier save lands

## How it should work
Three values, kept apart:
- **Stored**: what the board has
- **Shown**: the last text sent, or the stored text when nothing is being saved
- **Typed**: text not sent yet

| Event | Result |
|---|---|
| Save starts | Shown = the sent text, typed is cleared, pending count goes up |
| Stored changes while a save is pending | Nothing on screen changes |
| Last pending save ends, nothing typed | Shown = stored. Covers success and failure |
| Last pending save ends, text is being typed | Screen stays as it is. The next save sends the typed text |
| Stored changes, no save pending | If it differs from shown: shown = stored and typed is dropped, as today |
| User leaves the field, typed differs from shown | Save it |
| User leaves the field, nothing typed or typed equals shown | Typed is cleared. With no save pending, shown = stored |
| Editor closes with typed text that differs from shown | Save it. Saves already sent carry on |

## Cases
Each applies to the Lead orchestrator prompt and to global rules unless it says otherwise.

1. A, B, C: delete A, delete B, first save lands → C, before and after the second save lands
2. Delete A, save fails → A, B, C
3. First save fails, second lands → the second text
4. First save lands, second fails → the first text
5. Both fail → the original text
6. Lead orchestrator Text view: leave the box, type more, first save lands → the newer typing stays, and is saved on leaving the box
7. Same as 6, but the first save fails → the newer typing stays
8. Undo during a save: change A to B, then back to A before B lands → A is sent and A is stored at the end. Compare with shown, not stored
9. Delete rule 1, type in another rule, the delete fails → the typing stays. Leaving the field saves the whole list as shown, so the delete is sent again with it
10. Same as 9, but the typing is undone → leaving the field shows the stored list
11. Another window or agent changes the list while a rule is typed and no save is pending → the new list is shown and the typed edit is dropped. Closing the editor writes nothing. Today a held global edit keeps its row number and would overwrite the wrong rule
12. Changed elsewhere while a save is pending → the last write wins, as today. The stored result is shown afterwards
13. Editor closes while a save is pending → nothing breaks, and typed text is still saved
14. Lead orchestrator: Reset to default during a save → the default is shown and stays. Blank text and the default text both store `''`
15. Lead orchestrator: switch between Text and Rules with typed text → it is saved first, as today
16. Lead orchestrator: the board changes while Settings is open → typed text is saved to the board it was typed on
17. Locked workflow: global rule text stays editable, lane rules stay locked, as today

## PRD
Needed: three editors share new save logic, and mistakes lose the user's text.

## Design
Not needed: no control, text or layout changes. The existing editors start working as intended.

## Decisions (PRD agent)
- **Typed text also survives a failed save in the Rules views and global rules (case 9).** The Lead orchestrator keeps it today, so dropping it would be a new loss. Not replacing the list also keeps the edited row's number valid
- **Standing answers gets case 9 too.** It drops the typed edit today. One rule for all three is simpler, and nothing is lost
- **The Lead orchestrator editor keeps the board it was opened on**, with `:key="projectPath"`, like Standing answers and Variables. Today it saves to whichever board is open at that moment
- **No "Saving" or "Not saved" label.** The error banner already reports a failure
- **The global rules save becomes a function prop, `saveGlobalRules`.** An event can't return the save's promise

## Decisions (In Development agent)
- **The helper takes an optional `asStored` step.** Blank Lead orchestrator text and the default text are the same stored value, and blank global rules are dropped. Comparing after that step avoids a save that changes nothing
- **Undone typing in the Lead orchestrator's Rules view does not save.** That view rewrites headings and blank lines as bullets, so leaving the field would have rewritten a prompt nobody changed
- **Known limit: pending saves are counted per open editor.** Reopening an editor while its two last saves are still landing can show the first one until the second lands

## Decisions (Merge Request Review agent)
- **The global rule field shows the typed text, not only the shown text.** Vue resets the field on every render, so a save landing wiped the typing
- **Each board has one fixed save function per rule kind, `globalRulesSavers` in `boardContext.ts`.** A new function per render made the rules editor render again and wipe typed text. It also stays tied to the board it was made for
- **The Graph view's rules editor is keyed by board too.** Boards share lane ids, so an editor with a pending save could carry one board's rules to another

## Execution plan
1. **Helper**, `src/components/useSavedCopy.ts` (the name is free to change). It takes a function that reads the stored value and one that saves. It gives back shown, typed, and functions to hold typing, save, and finish typing (the "leaves the field" rows). Compare lists by content, for example with `JSON.stringify`
	- Lower the pending count in `finally`
	- Wait for `nextTick()` after the save and before lowering the count. `PromptRulesEditor` reads the stored list from a prop, which updates only when its parent renders again
	- Typed must be reactive: the Text view shows it
	- It must not depend on the component still being mounted
2. **`StandingAnswersSettings.vue`**: use the helper and remove its own count. Existing tests pass unchanged
3. **`LeadOrchestratorSettings.vue`**: use the helper
	- Text view: replace `v-model="draft"` with `:value` = typed, or shown when nothing is typed, and hold typing on `@input`
	- Rules view: keep passing shown, not typed, as `:prompt`. Row keys contain the rule text, so passing typed text would replace the focused field (#305)
	- Read and save through the path the editor was opened on. Add `:key="projectPath"` in `BoardView.vue`
4. **`PromptRulesEditor.vue`**: replace the `saveGlobal` event with an optional `saveGlobalRules` function prop, and `savedGlobalRules` plus its watch with the helper. Clear `unsavedGlobalEdit` when the list is replaced, or replace it with the helper's typed list
5. **Leaving a field without a change**: the browser sends no `change` event when typing is undone. Listen for `focusout` on the rules editor: a listener set by the parent reaches its root element. `change` comes first, so a normal edit is saved once
6. **Callers**: pass `:save-global-rules` in both places in `LaneSettingsModal.vue` and in `TicketGraph.vue`, returning the promise from `store.setGlobalRules`
7. **Docs**: in `feature-map.md`, add to the Global rules entry (and the Lead orchestrator prompt entry, if it covers editing) that quick edits keep the newest text and a failed save shows the stored one

## Tests
- `LeadOrchestratorSettings.test.ts`: cases 1, 2, 6, 7, 8, 9, 16
- `PromptRulesEditor.test.ts`: cases 1, 2, 9, 11
- `StandingAnswersSettings.test.ts`: case 9
- Helper: cases 3, 4, 5 and 10, in its own test file or through one editor. No need to repeat them per editor
- Case 1 uses saves that land when the test says so, as "keeps a deleted answer gone while an earlier save lands" does
- In `PromptRulesEditor.test.ts`, mount the editor in a small parent that owns the list, so the prop updates as it does in the app
- Change "keeps a rule being typed while the previous save is still landing" (`LeadOrchestratorSettings.test.ts`): its mock has to end after the board changes
- Change the checks that read `emitted('saveGlobal')` or pass `onSaveGlobal` to use a mock function
- In the running app, on a throwaway project named for #369: two quick deletes in the Lead orchestrator Rules view, in Lane settings and in the Graph view, then typing in the Text view right after leaving it. Reopen each and check the stored text. Close the test window and remove the project afterwards

## Acceptance criteria
- Two quick edits in either editor never bring back the older text
- After a failed save the editor shows what is stored. While text is being typed, this waits until the user leaves the field
- Text typed in the Lead orchestrator's Text view while an earlier save lands or fails is kept
- One test per editor for each case above that the Tests section names
- Standing answers, the Lead orchestrator prompt and global rules use the same helper

## Out of scope
- `VariablesSettings.vue` and the lane prompts in `LaneSettingsModal.vue`: they already count saves per row or field
- Error banner text
- Merging changes made in two places at once
- Moving a rule between lane and global sends two saves. If only one fails, the rule can end up in neither list or in both. That happens today and needs its own ticket
