# PRD — Ticket #379: ☕ Support button in both headers

## What we're building
A `☕ Support` button in the projects dashboard header and the ticket board header. It opens a live, pay-what-you-want Stripe payment link in the default browser: $20 suggested, $5 minimum.

## Who it's for
People who use Phase999 and want to give something back. The payments go to the owner's East End Systems Stripe account.

## Problem
Phase999 has no way to take a contribution, so anyone willing to pay has nowhere to do it.

## How it should work
| Situation | Result |
|---|---|
| Click `☕ Support` in either header | The payment link opens in the default browser. The app stays on the same page |
| Header too narrow | The button moves into the `⋯` menu with the other extra actions. Clicking it there opens the link and closes the menu |
| Keyboard | Reached with Tab, works with Enter and Space |
| Screen reader | Announced as "Support"; the cup is hidden |
| Offline | The button stays enabled. The browser shows its own connection error |

- Looks like the other secondary header buttons. Tooltip: "Support Phase999 (opens Stripe in your browser)".
- Position: last item in the group that collapses, so after `Dirs` on the dashboard and after `+ Swim lane` on the board. Design can change this.
- Always shown. No setting to hide it and no prompts asking for money.

## Technical direction
1. **One component**, `src/components/SupportButton.vue`, holds the button and the URL constant. No props, store or IPC.
2. **Use a real `<button class="secondary">` that calls `window.open(url, '_blank', 'noreferrer')`.** Every header style in `base.css` targets `button`, including the `⋯` menu rows, so an `<a>` would need those rules duplicated. `setWindowOpenHandler` in `electron/main.ts` passes web URLs to `shell.openExternal` and denies the new window.
3. Render it inside the existing `<Teleport :to="TITLEBAR_OVERFLOW_MENU">` in `DashboardView.vue` and `BoardTitlebar.vue`. On the board that is the second Teleport, on the right. Nothing in `TitlebarOverflow.vue` changes.
4. Add the button to both header tables in `feature-map.md` (Dashboard 2.1 and the board).

### Stripe objects
Create once, live, in East End Systems (`acct_1Um0E6DUtna9y25T`), during In Development:

| Object | Settings |
|---|---|
| Product | name "Support Phase999" |
| Price | one-time, `currency=usd`, `custom_unit_amount`: `enabled=true`, `preset=2000`, `minimum=500` |
| Payment link | that price, quantity 1, quantity not adjustable |

- Confirm the account id, then list live products and payment links. Reuse "Support Phase999" if it is already there.
- Record the product, price and link ids on the ticket. Only the `https://buy.stripe.com/...` URL goes in the repo.
- Don't touch "Buy me a coffee in space" or "SYZR — pay what you want".

### Watch out for
- **Write access is untested.** Only live reads were checked. If a create is refused, the user has to run `stripe login` again or create the objects in the Stripe Dashboard. Don't ship a placeholder or test-mode link.
- **The headers get wider**, so buttons collapse into `⋯` at a larger window width than today. Check both headers at 960px and at full width.

## Acceptance criteria
- [ ] Both headers show `☕ Support`, from one shared component and one URL constant
- [ ] Clicking it opens the live link in the default browser, and the app stays where it was
- [ ] In a narrow window the button is in the `⋯` menu and works there, with no sideways scroll at 960px
- [ ] The accessible name is "Support"
- [ ] The live link shows $20 suggested and rejects amounts under $5. No real payment made
- [ ] Rerunning the Stripe step creates no duplicates; the ids are on the ticket
- [ ] No Stripe keys in the repo
- [ ] One component test: the name is "Support" and a click opens the payment link
- [ ] `feature-map.md` lists the button in both headers

## Design
Mock: `Design/t379-support-button.html`, 7 frames on the app's real CSS. Attached to the ticket as "Design 1". Stitch timed out with no screen.

- **Button:** `☕ Support`, a plain `button.secondary`. Same height, border, fill, hover and focus ring as its neighbours. **No new CSS**
- **Cup:** the `☕` emoji in full colour, like `📊` on Metrics. Markup: `<span aria-hidden="true">☕</span> Support`
- **Tooltip:** "Support Phase999 (opens Stripe in your browser)"
- **Position:** last in the group that collapses, as the PRD has it. Dashboard: after "Dirs", before "Scan". Board: after "+ Swim lane", before "⚙ Settings"
- **In the `⋯` menu:** last row, full width, left-aligned like the others
- **Motion, badge or accent colour:** none. It shouldn't compete with "Scan" or "+ Ticket"

**Both headers now collapse at the default 1280px window.** Support adds about 114px:

| Header | Width needed before | With Support |
|---|---|---|
| Dashboard | 1168px | 1282px |
| Board | about 1278px | 1391px |

So at 1280px, "Open Tab", "Pull issues", "+ Swim lane" and the others move into `⋯` along with Support. Widths vary with the theme, "Open In", workflow and project names. Accepted, because the ticket asks for the button in both headers and the `⋯` menu keeps everything reachable. If one-click access at 1280px matters more, keep Support permanently in `⋯` on the board.

Measured in headless Chrome with a static mock. Check in the running app: the collapse at 1280px and 960px, and keyboard focus.

## Out of scope
- Recurring support, other currencies, in-app checkout
- Webhooks, supporter badges, tracking who paid
- Changes to other apps' Stripe products

## Decisions
- **Button plus `window.open`, not a link element** (PRD agent): it reuses all header button styling.
- **Collapses with the extra actions** (PRD agent): the main actions keep their space.
- **Stays enabled offline** (PRD agent): the browser already explains the failure.

## Design
Needed: it adds a visible button to both headers.
