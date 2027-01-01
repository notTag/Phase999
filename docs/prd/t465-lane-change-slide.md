# PRD: Slide a ticket between lanes (#465)

Required: yes. It leaves choices about technique, timing and what happens when one end isn't on screen.

This PRD is the spec. Where it differs from the ticket, the PRD wins.

Branch `t465-when-a-ticket`, worktree `.worktrees/t465`.

## What we're building
When a ticket changes lane, its card slides from its old place to its new one. The cards around it close the gap and make room in the same motion.

## Who it's for
The user watching a board, above all while Full Auto agents move tickets.

## Problem it solves
Today the card vanishes from one lane and appears in another in the same instant. It is easy to miss which ticket moved and where it went.

## How it should work
- **What slides**: any shown ticket whose lane changed, whoever moved it
- **The moving card** is a copy, drawn above the lanes and below menus and modals. The real card is already in its new lane, unseen until the copy lands on it
- **From**: the card's old place. For a drop, the place where the dragged card was released
- **To**: the real card's place, read again every frame, because lanes grow on hover and can scroll
- **Width** goes from the old card's to the new card's, as lanes can differ
- **The other cards** of the two lanes move up or down from where they were to where they are now
- **Timing**: 300 ms, ease-in-out, the same for every distance and for the other cards, so everything lands together. Confirmed by Design
- **Only on screen**: an end counts as on screen when the centre of the card is inside both its lane's visible part and the board's

## Cases

| Case | Result |
|---|---|
| Moved by an agent or another window | Slides when the board refreshes. That still waits while the user types, as today |
| Moved in the ticket modal | Slides behind the open modal |
| Moved from the right-click menu | Slides, then the card gets the focus, as today |
| Dropped by dragging | Slides from the release point to its slot |
| Several cards dropped together | All start at the release point and spread to their slots |
| Several tickets moved at once | All slide together |
| Dropped or reordered inside one lane | No slide, as today |
| Save fails and the ticket goes back | Slides back |
| Second move during a slide | The copy turns from where it is now to the newest lane. Never two copies of one ticket |
| Old place on screen, new one not | No slide. The card is gone, the others close the gap |
| New place on screen, old one not | The card fades in at its new place over the last 150 ms of the 300, once the others have mostly cleared it |
| Neither on screen | Nothing |
| Lane of more than 50 tickets, card not drawn | Counts as not on screen |
| New place partly cut off by the lane's or board's edge | The copy is clipped bit by bit on the way, so it lands cut exactly like the real card |
| Real card scrolled away, filtered out, deleted or its lane hidden during the slide | The copy is removed at once |
| Board, view or workflow switched during a slide | All copies are removed |
| First load, board or workflow switch, filter, search, showing a hidden lane | No slide: no ticket changed lane |
| Lane deleted, its tickets go to another lane | They slide like any move |
| Ticket created, deleted, restored, or moved to another workflow | No slide |
| Pointer over the new lane, which grows | The copy still ends exactly on the real card |
| Click on the real card's place during the slide | Works: the copy lets clicks through |
| The card had the focus, or something in it did | The card has the focus in its new lane, without scrolling the lane. Not if focus has since gone elsewhere, or the card isn't drawn |
| A drag starts during a slide | All motion ends at once, so the drop position is read from final places |
| An agent moves a ticket while the user drags another | The moved card slides; the other cards change place at once, so the drop line is right |
| Reduce Motion on | No slide, no fade, no moving neighbours. Focus is still kept |
| Window hidden or minimised | No slide |
| Page find, screen readers, tab order | The copy is `inert` and `aria-hidden`. It has no `data-ticket-id`, or `focusTicketCard` could pick it |

## Decisions
- **Design: the late fade-in.** At the start of the slide the other cards still cover the spot, and the two overlapped in the demo
- **Design: no Stitch screen.** The lane prompt has no project id filled in, and Stitch makes stills, which can't show a motion
- **A copy above the lanes, not the View Transitions API.** That API runs one transition at a time and a new one cuts the old one short, works from snapshots while the landing place can still move, and needs extra work to let clicks through. Agents move tickets at any moment. From its documented behaviour, not tested here
- **No new dependency.** #207 is still undecided. The timing sits in two constants, so a shared one can replace it later
- **Same length for every distance**, so cards moved together land together
- **Fade in when only the new place is on screen**, so an arriving ticket is still noticed. Nothing for the reverse: a fading card would hang over the closing gap
- **Compare the lane stored on each ticket, not which cards are shown.** That alone keeps filters, search, hiding and first loads from setting off slides
- **Focus is restored with `preventScroll`**, so an agent's move never scrolls the user's lane
- **Development: the copy follows its card's content.** An agent badge or other line that appears during the slide shows on the copy too, or the landing would jump
- **Development: a moved ticket's time in lane restarts in the same instant as the move.** It used to appear only once the save returned, which changed the card's height mid-slide. The database still writes the real visits
- **Development: a hidden real card shows itself again after 600 ms at the latest**, so a slide that is cut short can't leave a ticket invisible
- **Development: arrow keys skip the copies** when they look for the next card
- **Review: the lift is an element, not `::after`.** #466 draws its agent glow on the card's `::after`, and the two would have replaced each other
- **Review: the late fade-in and the make-room motion have separate ids**, so a second ticket entering the lane no longer ends the fade

## Design
Working demo: `Design/t465-lane-change-slide.html`. Open it from the repo in a browser. It runs the technique below on the app's real CSS, with slow motion, Reduce Motion, dark, see-through cards and dragging. Filmstrip: "Design 1" on the ticket.

- **Length and easing**: 300 ms (`motion.duration.navigation`), `ease-in-out` (`motion.easing.movement`), straight line, no scaling, no stagger
- **The lift**: `.ticket-slide-lift`, an element of its own in the copy (the demo uses `::after`), behind the card's own fill, holds a solid `--color-surface` back and the dragged lane's shadow, `0 8px 24px rgb(0 0 0 / 0.25)`. Its opacity goes 0 → 1 at 30%, holds to 60%, then → 0. Shadow and solid back both fade, so a see-through card doesn't pop on landing. Only opacity animates, not the shadow
- **Border**: unchanged. The accent border stays for hover and focus
- **Several dropped cards** spread from a pile at the release point, the dragged card on top. Append its copy last
- **Landing under the pointer**: after a drop the pointer is over the real card, whose hover border and growth would pop in. `data-sliding` on the real card keeps it at rest; its normal hover eases in after landing. An attribute, as Vue rewrites `class`
- **Layer**: `z-index: 4`
- **CSS**: the three rules under "NEW CSS" in the demo go into `board.css` as they are

How the demo does it, worth copying:
- The copy's clock is an empty animation, `copy.animate([], { duration, easing })`. Each frame reads `effect.getComputedTiming().progress`, already eased. No easing maths, and in step with the other cards
- Cards already sliding also get the make-room motion. The copy follows its real card, so a card inserted above it mid-slide doesn't make it jump
- A second move takes over the copy's place and the lift's current opacity
- The copy has `transition: none`, as `.ticket` has 180 ms transitions

Checked in headless Chrome, not in the app: every button in the demo except "Across the board", a three-card drop, a card inserted above mid-slide, Reduce Motion with focus kept, dark with see-through cards. Left for the running app: high-contrast themes, the modal and menu paths, lanes over 50 tickets, stacked lanes, hardware acceleration off.

## Execution plan
1. **New composable** `src/components/board/useLaneChangeSlide.ts`, called from `BoardLanes.vue` with the board element, the project path, the board's tickets and the dragged ticket's id
2. **Spot the moves**: watch a map of ticket id to `laneId` with the default `pre` flush, so the old cards are still on the page. Skip it if the project changed. Before the update, record: the moved cards' places (a running copy's place wins, then a release place), the places of the other drawn cards in the two lanes, and whether focus is in a moved card
3. **After the update** (`nextTick`): restore focus first, also with Reduce Motion. Then find each new card and choose slide, fade or nothing
4. **Slide**: `cloneNode(true)` of the new card, without `data-ticket-id`, `inert`, `aria-hidden`, `position: fixed`, `pointer-events: none`, appended to the board element so it goes when the board does. One `requestAnimationFrame` loop moves all copies towards the real cards' current rects and removes each at the end
5. **Hide the real card** with a Web Animations opacity effect, cancelled on landing. Not a class: Vue rewrites `class`, and `.ticket` has a 180 ms opacity transition that would make the landing flicker. Not `visibility`: it drops focus
6. **The other cards**: `element.animate` on `translate` from the vertical difference to 0. Cancel what runs on them before measuring the new place, after recording the visible one
7. **Drops**, `useTicketDrag.ts`: keep the grab offset in `startTicketDrag`. In `dropOnLane`, hand over the release place for the carried ids before `dropTickets`, and clear it when that settles: the board may update later than the drop. Finish all motion in `startTicketDrag`
8. **Styles**, `src/styles/board.css`: the copy, from the demo's "NEW CSS" block
9. **Docs**: `feature-map.md`, in the board section beside "Lane order"

## Tests
Names include #465. happy-dom has no layout, so tests supply the rects.
- `useLaneChangeSlide.test.ts`: a lane change slides from old to new place; a release place wins; several at once; a second move starts at the copy's place and leaves one copy; each on/off screen combination; filter, search, project switch, first load and same-lane reorder do nothing; Reduce Motion does nothing but keep focus; focus isn't taken from elsewhere; a removed card removes its copy; the copy has no `data-ticket-id`; unmount cleans up
- In the running app (`scripts/test-app.mjs`, window named for #465): a move written to the test database from outside, the modal, the menu, one and several dragged cards, a second move mid-slide, a lane over 50 tickets, a scrolled board, stacked lanes, lanes of different widths, Reduce Motion, no flicker on landing. Close the window afterwards

## Done when
The ticket's acceptance criteria and every row under Cases hold, and typecheck and tests pass.

## Not checked in this lane
The PRD lane prototyped nothing. The Design demo has since tried steps 4 to 6 outside the app. Step 2, spotting the moves in Vue, carries the most risk: build it first.

## Out of scope
As in the ticket: #207's animations, lane reordering, new and deleted tickets, Graph view, Launch queue, a setting to turn it off.
