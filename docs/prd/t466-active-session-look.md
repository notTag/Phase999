# PRD — Ticket #466: "Active session" drop down in UI Settings

Branch `t466-under-ui-settings`, worktree `.worktrees/t466`.

## What we're building
Two controls in Settings → UI Settings → Appearance:
- **Active session**, a drop down: **Green dot** (default, today's look) or **Glowing border**
- **Pulse rate**, a slider with a number box, shown only while Glowing border is chosen

With Glowing border, every ticket card with a running agent gets a green border that glows and pulses, in place of the dot.

## Who it's for
Anyone running several agents at once who looks at the board to see which tickets are being worked on.

## Problem
A running agent shows only as an 8px dot next to the title. On a full board it is easy to miss.

## How it should work

### Controls
| | Active session | Pulse rate |
|---|---|---|
| Key | `activeSession` | `activeSessionPulseRate` |
| Kind | choice: `dot` "Green dot", `glow` "Glowing border" | range, whole numbers |
| Default | `dot` | 40 |
| Range | | 10 to 120 pulses per minute |
| CSS variable | `--ui-active-session` | `--ui-active-session-pulse-rate` |
| Scope | `board` | `board` |

- They go at the end of the Appearance list, Pulse rate right after Active session
- Saving, clamping and restoring come from the existing control list. Nothing is added to the database

### Card
- A card glows exactly when it would show the green dot today: when `agentBadge` in `TicketCard.vue` is the running badge. No new rule for what counts as running
- The glow is the same green as the dot, `--agent-status-green`, on every theme
- One pulse takes 60 seconds divided by the rate: 6 s at 10, 1.5 s at 40, 0.5 s at 120
- The glow fades but never disappears, so a card can be recognized at any moment

## Cases

| Case | Result |
|---|---|
| Never changed, or saved settings from an older version | Green dot, rate 40. The board looks as it does today |
| Saved choice is unknown, or the rate is junk or out of range | Choice and junk go back to the default, a number is clamped to 10 to 120 |
| Glowing border chosen | Slider appears under the drop down. Running cards change at once |
| Back to Green dot | Slider goes away, its value is kept. Dots return at once |
| Empty or non-numeric text in the number box | Goes back to the current value, like the other boxes |
| Reset appearance on a board, either option chosen | Green dot and 40, **also when the slider is hidden** |
| Reset appearance on the Dashboard | Neither value changes. They are board controls |
| Settings opened on the Dashboard | Neither control shows |
| Agent starts or finishes | Glow starts or stops with the badge. A finished card shows its ✓ ✕ ! or ⏸ badge as today |
| Ticket waiting to start, or a failed launch shown in its own block | No glow, as there is no dot today |
| Script run | Glows. Screen readers get "Script running" |
| Reduced motion on in the system | Steady glow at full strength, no pulse. The slider still shows and still saves |
| First or last card in a lane, hover grow at 0%, 5% and 25% | Glow not cut off on any side |
| Lane scrolled | Cards are cut off at the lane's edges as they are today, glow included |
| Two running cards next to each other | Each has its own glow. They don't have to pulse together |
| Hovered card | The glow follows the card as it grows |
| Card focused with the keyboard | The accent border that shows focus stays visible. With hover grow at 0% it is the only sign of focus |
| Selected card | The 4px selection bar stays visible |
| Card radius 0 or 24, card opacity 0% | Glow follows the radius, and keeps its strength at any opacity |
| Card dragged, alone or in a stack | Drag image is readable. Its glow is steady, and the drop line lands where it does today |
| Other checked cards in a multi-ticket drag | They fade as today, glow included |
| Lane with over 50 cards | Cards scrolled back into view glow again. The pulse may start over |
| Click, ⌘-click, right-click, links on a glowing card | Work as before. The glow never takes the pointer |

## Execution plan

1. **Control list (`src/uiDemo.ts`)**
   - Add both controls
   - Add an optional condition to `RangeControl`, such as `shownWhen: { key: 'activeSession', value: 'glow' }`. Only Pulse rate uses it
2. **Settings panel (`src/components/UiSettingsPanel.vue`)**
   - Split `visibleControls` in two: the controls in scope (today's filter), and of those the ones whose condition is met
   - Draw the rows from the second. Give `resetUiDemo` the **first**, or a hidden rate would not be reset
3. **Card (`src/components/TicketCard.vue`)**
   - Add a class to the card, such as `ticket-agent-glow`, when the badge is running and `uiDemoValues.activeSession` is `glow`. Test the badge kind, not its label, which differs for scripts
   - Keep the dot's element in the page with its `role="img"` and label, and hide it visually without leaving a gap before the title. `display: none` and `visibility: hidden` would hide it from screen readers too. The app's way is `clip-path: inset(50%)`, as in `.prompt-diff-spoken`
4. **Glow (`src/styles/board.css`)**
   - Draw it on `.ticket-agent-glow::after`, with `pointer-events: none` and `border-radius: inherit`. `::before` holds the card's background, border and selection bar, so fading it would fade the card
   - Pulse with a new keyframe that changes only `opacity`, lasting `calc(60s / var(--ui-active-session-pulse-rate, 40))`. `agent-status-pulse` also animates `box-shadow`, which is repainted on every frame
   - Add `::after` to the hover grow rule, the `.ticket-at-rest` rule and the transitions of `::before`, including the reduced motion ones, so the two layers move together
   - The glow is only shadows outside the card, so the accent border of hover and focus shows without a rule for it. Keyboard focus also gets a 2px accent line inside the card
   - No animation with reduced motion or inside `.ticket-drag-stack`
5. **Room for the glow (`.lane-body` in `board.css`)**
   - Today it clips the glow. `overflow-y: auto` clips sideways too, there is no side padding, and the top and bottom padding is `hover grow × 1.2px`, which is 0 at 0%
   - Add the glow's reach to the padding on all four sides and take the same amount off with negative margins. Cards then stay exactly where they are
   - Keep the reach at 8px or less: the gap between cards and above the lane body is 8px, and the lane's padding is 12px
   - Side effect to check: the scrollbar moves toward the lane's edge, near `.lane-resize-handle`. Both must still be easy to grab. Scrolled cards also pass closer to the lane heading
6. **Docs (`feature-map.md`)**: the Appearance list, the hidden slider, Reset, and the running badge in the Ticket card section

## Acceptance criteria
The ticket's list stands. In addition:
- [ ] Reset appearance with Green dot chosen puts a changed pulse rate back to 40
- [ ] With Green dot chosen, cards have the same position and size as on `main`, at hover grow 0%, 5% and 25%
- [ ] Keyboard focus is visible on a glowing card at hover grow 0%
- [ ] The scrollbar and the lane resize handle both still work with the mouse
- [ ] The drop line is right at the top, middle and bottom of a lane, and in an empty lane

## Tests
- `src/uiDemo.test.ts`: both defaults (the test that lists every default needs them too), rate clamped to 10 and 120, unknown choice goes back to `dot`
- `src/components/UiSettingsPanel.test.ts`: slider shown and hidden, value kept, reset while hidden, neither control on the Dashboard. The check on line 37 expects every control on a board, so it has to leave out the hidden slider
- `src/components/TicketCard.test.ts`: glow for a running agent and a running script with their labels still there, none with `dot`, none for the other badges or a ticket waiting to start. Put `uiDemoValues` back after each test
- In the running app, in a test window named for #466 and closed afterwards: the visual cases above in a light and a dark theme, reduced motion, and a restart

## Decisions
- The glow replaces the dot, and only running cards glow (from the ticket)
- Pulse rate is in pulses per minute, 10 to 120, default 40 (from the ticket). 120 is 2 flashes a second, under the accessibility limit of 3
- Controls go at the end of the list: they are about the board's cards, and nothing else moves
- The dot's "Agent running" tooltip goes away with the dot. A tooltip on the whole card would show on every hover
- The slider stays visible with reduced motion. Hiding it would need a second condition, and the setting still counts once reduced motion is turned off
- Room for the glow is there with either option, so switching never moves a card
- Drop positions leave the lane body's glow room out (`cardViewportOf` in `useTicketDrag.ts`), or the drop line in an empty lane would sit 8px higher, on the lane heading
- A single dragged card's glow is steady too, through `.ticket-at-rest`, so the drag image never catches a dim moment of the pulse

## Out of scope
- Changing the glow's color, or a pulse rate for the dot
- Changing what counts as running
- Glowing anywhere but the board's ticket cards
- Moving appearance settings into the database (#430)

## Design
Mock: `Design/t466-active-session-look.html`, 5 frames on the app's real CSS. Attached to the ticket as "Design 1". Stitch timed out with no screen. The mock's "NEW CSS" block goes in `src/styles/board.css`. Design wins on wording and looks, the rest of this PRD on behaviour.

### Settings
- Labels: **Active session** and **Pulse rate (per min)**. The unit is in the label, as in "Ticket hover grow %", and it fits the 9rem label column on one line
- Both use the existing rows, no new styles

### Glow
- The card's own 1px border turns green and stays at full strength. That is the floor of the pulse
- Around it, a 1px green ring and a soft halo that ends 8px from the card: `0 0 0 1px, 0 0 7px 1px`. Both are shadows on `::after`, so they follow any radius, 0 included
- Only ring and halo pulse, from full strength to 35% and back, `ease-in-out`
- Reduced motion and the drag image: full strength, no pulse

### States
- **Hover**: the 1px accent border replaces the green one, ring and halo stay and grow with the card
- **Keyboard focus**: a 2px accent line inside the card, next to the accent border. 1px alone is hard to tell from the green on themes with a greenish accent, such as Solarized Dark
- **Selected**: the 4px bar lies inside the border, and the glow outside it, so neither covers the other

### Checked
- Headless Chrome, Solarized Light, Solarized Dark, HC Light and HC Dark, at both ends of the pulse
- With the new lane padding, cards keep their exact position and size at hover grow 0%, 5% and 25%, in lanes that scroll and lanes that don't
- The green has only 1.9:1 contrast against the lane on Solarized Light and 2.1:1 on HC Light, under the 3:1 guideline, as the dot has today. The ticket fixes the color, so the steady border and the width make up for it. On the 15 dark themes it is 6.5:1 or more
- Not checked: the running app, scrollbar and resize handle, the drop line, a screen reader

## Open questions
None.
