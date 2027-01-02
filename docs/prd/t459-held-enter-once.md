# PRD: Holding Enter activates a button once (#459)

Required: yes. The ticket left open which buttons keep repeating and whether section headings are covered.

This PRD is the spec. Where it differs from the ticket, the PRD wins. Line numbers and file lists are from the branch with main merged in on 2027-01-01, which includes #470.

Branch `t459-holding-enter-to`, worktree `.worktrees/t459`.

## What we're building
One rule for the whole app: a repeated Enter never activates a button or a section heading. It replaces the `ignoreHeldKey` handler that each button has to remember today.

## Who it's for
Anyone who uses the app with the keyboard.

## Problem it solves
A held Enter presses whatever button the focus lands on next. Closing a dialog puts focus on the button that opened it, so the dialog opens again. It has been fixed one button at a time in #425, #440, #358 and #470, and each new dialog can bring it back.

## How it should work
- While Enter is held, the browser sends `keydown` again and again with `event.repeat` set, and each one presses the focused button. The rule cancels those repeats when the focused element is a `<button>` or a `<summary>`
- The first press always works. Letting go and pressing again works
- Inside an element marked `data-repeats-while-held`, repeats still go through
- Nothing else changes: where focus goes, mouse clicks, Space, Tab, arrow keys, text fields

### Buttons that keep repeating
| Buttons | File | Why |
|---|---|---|
| − and + for agents starting at once | `src/components/AgentStartLimitSetting.vue` | Steps a number |
| − and + for the poll minutes | `src/components/board/OrchestratorPollStepper.vue` | Steps a number |
| ↑ and ↓ in page find | `src/components/PageFind.vue` | Same as holding Enter in the find field, which steps through matches |

## Cases

| Case | Result |
|---|---|
| × held in **Active Sessions** (the Open Tab dialog), opened from `>_`, the board's title bar, the dashboard or ⋯ | Closes once and stays closed. Focus is on the opener |
| × held in Questions or Trash | Same |
| Cancel held in the close question of an Active Sessions row | The question closes once. Focus is on that row's × |
| Enter held on a button that opens a dialog | Opens once. The dialog's focused button isn't pressed |
| Enter held on a menu button or menu item | Runs once |
| Buttons guarded today | Still guarded, see the removal list below |
| Enter held on a section heading (`<summary>`) | Opens or closes once. Today it flickers |
| Enter held on the previous or next arrow of a ticket or lane window | One step. Today it can flip through many |
| Enter held on − or + | Repeats. At the limit, or while a save runs, extra steps are dropped as today |
| Enter held on ↑ or ↓ in page find | Repeats |
| Enter held on × in page find | Closes once. The button that gets focus back isn't pressed |
| Enter held in a text area | New lines, as today |
| Enter held in a one-line field | As today. If focus moves to a button, that button isn't pressed |
| Shift, ⌘, ⌃ or ⌥ held with Enter on a button | Same rule |
| Enter on the number pad | Same rule: `event.key` is also `Enter` |
| Space held on a button | As today: a button acts when Space is released |
| Double-click | Not covered. The launch queue keeps `leaveOnSingleClick` |
| Disabled or `aria-disabled` button | As today |
| Button moved by `<Teleport>` into the ⋯ menu, or added later | Covered: the listener is on `window` |
| A component stops the key from going further | Still covered: the rule runs first, in the capture phase |
| Web version | Covered: same `src/main.ts` |

## Decisions
- **Section headings are covered.** They act like buttons, and nobody wants one to flicker
- **Links are not covered.** They aren't buttons and the app never moves focus to one
- **Previous and next arrows don't repeat.** Each step loads another ticket or lane, and the ticket asks for once unless repeating is useful
- **The exception is an attribute in the markup**, so the rule needs no list of components. On the steppers it goes on the `.poll-stepper` group. In page find it goes on ↑ and ↓ themselves, because × sits in the same section
- **No tracking of which button was pressed first.** A held Enter could repeat on a marked button only if focus moved there mid-hold. No code focuses one of them
- **Enter only.** `ignoreHeldKey` also cancelled other held keys, such as Tab, on its buttons. That was a side effect, and no other held key presses a button
- **↑ and ↓ stay marked, though they move one match per hold** (checked in the running app). The rule lets the repeats through, but Chromium takes focus off the button when it jumps to a match, so they land on the page. That was so before this ticket, and holding Enter in the find field is the way to step through matches
- **Tests turn the rule on themselves.** A shared setup file would also run for the many tests without a `window`

## Execution plan
1. **Rule**: add `src/heldEnter.ts` with one function, `ignoreHeldEnterOnButtons()`. It adds a `keydown` listener on `window` with capture on and returns a function that removes it. The listener calls `preventDefault()` when `event.repeat` is set, `event.key` is `Enter`, the target matches `button, summary`, and the target has no `closest('[data-repeats-while-held]')`. It doesn't stop the event
2. **Turn it on** in `src/main.ts`, before `mount`
3. **Mark** the three exceptions above
4. **Remove** every `ignoreHeldKey` handler and import, then `src/components/ignoreHeldKey.ts`:
   - `AddMenu.vue` (two), `OpenTabDialog.vue`, `ScanDirectoriesModal.vue` (two), `TitlebarOverflow.vue`, `WorkflowPicker.vue` (four)
   - `board/BoardLanes.vue`, `board/ConfirmDeleteModal.vue`, `board/LaneSettingsModal.vue`, `board/PromptProposals.vue` (four), `board/TrashModal.vue`
   - `views/DashboardView.vue`: Dirs, and any other use the search finds
   - The separate copy in `board/LaunchQueue.vue`
   - Search for `ignoreHeldKey` again at the end: main may have gained more. None may be left
   - Keep the `!event.repeat` check in `board/QuestionCard.vue`: it guards ⌘Enter in a text area
5. **Tests** (criterion 9). happy-dom doesn't press a button on Enter, so assert `defaultPrevented` on a repeated `keydown` sent to the focused element. Mount with `attachTo: document.body`, or the event never reaches `window`. Turn the rule on before each test and off after it
   - New `src/heldEnter.test.ts`: button and summary cancelled; first press, text area, input, Space and Tab not cancelled; marked group not cancelled; a component that stops the key doesn't matter
   - Steppers and ↑ ↓: a repeated Enter is not cancelled, in `AgentStartLimitSetting.test.ts` and `PageFind.test.ts`, plus the poll stepper in the lane settings or auto run tests
   - Seven openers: close the dialog, check that focus is on the opener, then that a repeated Enter on it is cancelled. Board `>_`, title bar, ⋯, Questions and Trash in `BoardView.test.ts`; the dashboard's in `DashboardView.test.ts`; the row × in `OpenTabModal.test.ts`
   - Update the tests that rely on the old handlers: `AddMenu.test.ts`, `OpenTabDialog.test.ts`, `LaneSettingsModal.test.ts`, `LaunchQueue.test.ts`, `lanePromptMarker.test.ts`, `DashboardView.test.ts`
6. **Check in the running app** with `bun run test-app --ticket 459 --no-agents`: hold Enter on × for each opener, on a stepper, on a section heading and in a text area. Close the app after. Send real key repeats, since a made-up `keydown` doesn't press a button. If a permission check blocks this, list it as not done in the PR
7. **Docs**: in `docs/bugs.md`, change the held-key entry so its mitigation is the app-wide rule, and add this fix. In `feature-map.md`, state the rule once with its exceptions
8. `bun install` first (the worktree has no `node_modules`), then `bun run typecheck` and `bun run test`

## Acceptance criteria
The ticket's nine, with these additions:
- Criterion 1 also covers `<summary>` headings
- Criterion 6 also covers ↑ and ↓ in page find
- Criterion 8 also covers the buttons #470 guarded: **+** menus and their items, the workflow picker, × in the shared dialog, Scan directories, and Cancel in delete confirmations

## Design
Not needed. It makes existing buttons work as already intended, with nothing new on screen.

## Open questions
None.
