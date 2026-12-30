# PRD: #411 Resize stacked lanes vertically

Branch `t411-when-swimlanes-are` · worktree `.worktrees/t411`

## Verdicts
- PRD required: yes. It adds a control, a saved preference and rules for how a stack shares its height
- Design: needed. It adds a visible, draggable handle to the board
- Next lane: Design (Next Lane rule 1)

## What we're building
A drag handle in the gap between two stacked lanes. Dragging it moves height from one lane to the other. The split is remembered for each user and board, like lane widths.

## Who it's for
Anyone who stacks lanes to fit more of a board on screen, and has a busy lane sharing a column with a quiet one.

## Problem it solves
Stacked lanes always split their column evenly. A lane with 20 tickets gets the same height as an empty one, so the user scrolls the busy lane while space beside it sits unused.

## How it should work

### Dragging
- Every gap between two visible stacked lanes has a handle, as wide as the lanes. A column with one visible lane has none, and there is none below the bottom lane
- The two lanes beside the handle trade height. Other lanes in the stack don't move, and the stack always fills the column
- The edge stays under the pointer. The result is saved once, on release. Releasing where the drag began saves nothing
- Double-click splits the pair's combined height evenly between them. Other lanes keep theirs

### Keyboard and screen reader
- The handle can be focused and shows a focus ring
- Arrow Up and Arrow Down move it 16 px a press. Holding the key moves it continuously and saves once, when the key is released
- Enter does what double-click does
- It is announced as a horizontal separator named "Resize <upper lane> and <lower lane>", with its current position (`aria-valuenow`)

### Minimum height
- A resize can't take a lane below 120 px, or 160 px for the Release lane, which has a button under its heading. Design may adjust both numbers
- The limit applies to resizing only. A short window or a tall stack can still squeeze lanes below it, as today, and the saved split doesn't change
- When a pair is too short for both minimums, its handle doesn't move

### What is remembered
| Change | Result |
|---|---|
| Window resized | Lanes keep their proportions |
| Lane hidden or filtered out | The rest fill the column in proportion. The split returns when the lane does |
| Two lanes left with a hidden one between them | They get a handle and trade height directly |
| Lane moved to another stack | It keeps its weight there |
| Lane alone in its column | Fills the column. Its weight is kept for later |
| New lane, or one never resized | Weight 1, so an untouched stack splits evenly |
| App restarted | Split restored |

## Implementation pointers
- `BoardPreferences` (`src/shared/preferences.ts`): add `laneHeightWeights: Record<string, number>`, default `{}`, and one setter that writes both lanes of a pair. `getBoardPreferences` fills the default for older boards. No migration
- New composable beside `useLaneResize.ts`, following its live value, then save on release, then clear pattern
- **Weights are not a share of total height.** Each lane has 26 px of padding and border that `flex: <weight> 1 0` doesn't scale. Convert with `height - 26` per lane, or the edge drifts from the pointer. Read the 26 from computed style, because theme settings may change it
- Keep the pair's weight sum the same, so other lanes don't move
- Scale the weights of a column's visible lanes to add up to at least 1. Below 1, flex leaves a gap
- `BoardLanes.vue`: put the handle inside the upper lane, positioned over the 12 px gap. As a flex child of the column it would add a second gap
- The handle then sits inside the lane's ticket drop area. Set `pointer-events: none` under `.board-ticket-dragging`, so dropping on a gap still does nothing
- Hover grow changes width only, so don't use `hoverGrowFactor` here
- `GraphPanelResizeHandle.vue` is the example for arrow keys on a separator

## Tests and docs to update
- `preferences.test.ts`: default for older boards, and the setter leaves other lanes alone
- New composable test: pointer tracking with padding counted, both minimums, pair sum kept, one save per drag and per held key, no save without movement, reset, scaling with a hidden lane
- `projectTypes.test.ts`: add the new exports to its list
- `feature-map.md`: the Stacking entry says stacked lanes "split the column height equally". Update it, and describe the handle next to the width one
- By eye in the running app, with "t411" in test titles: width resize, lane drag onto resized lanes, ticket drag, hover grow, restart. Close test windows afterwards

## Acceptance criteria
- [ ] Each gap between visible stacked lanes has a handle with a row-resize cursor. Single-lane columns and the bottom lane have none
- [ ] The edge follows the pointer, only the two lanes beside it change, and one save happens on release
- [ ] A resize never takes a lane below its minimum
- [ ] Untouched stacks split evenly
- [ ] After a window resize, a hidden lane, or a lane moved in or out, the lanes fill the column with no gap
- [ ] The split survives a restart
- [ ] Double-click and Enter even out the pair only
- [ ] Arrow keys move the handle, and a screen reader hears both lane names
- [ ] Width resize, lane drag, ticket drag and hover grow work as before

## Out of scope
- A stack taller than the board
- Collapsing lanes
- Sharing heights with other users
- Escape to cancel a resize. Width resize has none either

## Open questions
None

## Design
Mock: `Design/t411-resize-stacked-lanes.html`, 12 frames on the app's real CSS, plus a rules table. Attached to the ticket as "Design 1". Its handles work, so open it in a browser to try them. Stitch (project `11619235795664756494`) timed out with no screen, so the mock is the reference. Its "New CSS" block is the only styling to add.

| When | What |
|---|---|
| At rest and on hover | Nothing drawn. The row-resize cursor is the only cue and there is no tooltip, same as the width handle (#297) |
| Dragging | 4px `accent` line across the gap, same as the width handle. The lanes follow the pointer with no animation |
| Keyboard focus | The line plus a 2px `accent` ring inside the gap. A mouse press doesn't focus the handle |
| At a minimum | The edge stops, the line stays |
| Pair too short for both minimums | The handle stays, with the same cursor, and doesn't move |
| Ticket or lane being dragged | The handle ignores the pointer. Drop lines are unchanged |

- **Handle:** `.lane-height-resize-handle`, last child of the upper lane, exactly the 12px gap and the lane's full width. It doesn't overlap the width handle
- **Tab order:** after the upper lane's cards, before the lower lane's heading
- **`aria-valuenow`:** the upper lane's share of the pair's height, 0 to 100, rounded
- **Minimums stay 120px and 160px.** At the default font size both fit the heading, any Release button and a one-line card

**Added rule:** a short window can already hold one lane below its minimum. That lane may grow but not shrink further, and nothing jumps when the drag starts. So the limit is the smaller of the minimum and the lane's height when the drag starts.

**Checked in the mock:** a 60px drag moved the edge exactly 60px with padding counted, both minimums held, the third lane kept its height, and double-click and arrow keys worked.

**Not tested:** the real app, screen reader output.
