# PRD — Ticket #349: Contrast check for theme tokens across all themes

## What we're building
A unit test that measures the contrast of four state tokens in every theme from `@nick_tag_tech/themes` and fails when one drops below its floor. Also one color change: the dark `--color-row-hover` goes from 13% to 14%.

## Who it's for
Developers and agents who bump the theme package or change a token. Users benefit because hover and selection stay visible in every theme.

## Problem
Theme colors get checked in one theme and ship broken in others. #322's row hover was invisible in Theme+ and Gruvbox (contrast 1.00) and was only caught in the follow-up #327.

## How it should work

| Token | Measured against | Floor |
|---|---|---|
| `--color-row-hover` | `surface`, `surfaceRaised` and `surfaceOverlay` | 1.32 |
| `--color-hover` | `surface`, `surfaceRaised` and `surfaceOverlay` | 1.32 |
| `--color-selection` | `surface`, `surfaceRaised` and `surfaceOverlay` | 1.32 |
| `--color-text-on-accent` | `accent` | 4.5 |

- With several surfaces, the lowest ratio counts
- Semi-transparent colors are blended over the surface first, then the WCAG contrast ratio is taken
- Themes come from `themeList`, so a theme added by a package bump is covered without editing the test
- `--color-row-hover` is read from `src/styles/base.css`: the `:root` value for light themes, the `[data-theme-type='dark']` value for dark ones
- A failure names the theme, token, surface, measured ratio and floor

### Known failures
The user chose to only stop new failures; #464 fixes the colors. The test lists today's 23 failures by theme and token, with the lowest ratio:

| Token | Theme and ratio |
|---|---|
| `--color-hover` (14) | gruvbox 1.00, theme-plus 1.00, solarized-dark 1.02, monokai-dimmed 1.04, dark-plus 1.05, solarized-light 1.05, lunar-pink 1.06, claude-code 1.07, dark-modern 1.08, red 1.08, synthwave-84 1.09, codex 1.11, hermes 1.12, hc-light 1.14 |
| `--color-selection` (3) | solarized-dark 1.03, solarized-light 1.19, hermes 1.30 |
| `--color-text-on-accent` (6) | hc-dark 1.97, synthwave-84 2.27, theme-plus 2.36, solarized-light 2.72, red 2.86, solarized-dark 3.16 |

`--color-row-hover` has no entries: at 14% it passes in all 17 themes.

| Measured result | Test |
|---|---|
| Meets the floor, not listed | Passes |
| Below the floor, not listed | Fails: new failure |
| Below the floor, listed, same ratio or better | Passes |
| Below the floor, listed, lower than the listed ratio | Fails: got worse |
| Meets the floor, still listed | Fails: remove the entry |
| Listed theme no longer in `themeList` | Fails: remove the entry |

## Cases
- **`themeList` is empty**: fails. A loop over nothing must not pass
- **A `--color-row-hover` value is missing from `base.css`**: fails and says which one
- **More than two `--color-row-hover` declarations in `base.css`**: fails, because the test can't know which one the app uses
- **A color in a format the parser doesn't know**: throws with the value. An unparsed color gives `NaN`, and `NaN < floor` is false, so it would pass unnoticed. Today's formats are `#rrggbb`, `#rrggbbaa` and `rgb(r g b / n%)`
- **Ratio right at the floor**: compare the unrounded ratio with the floor. hermes selection on `surfaceRaised` is 1.31996, which prints as 1.32 but fails. Print four decimals in failures
- **Ratio against its listed value**: the list has two decimals, so round the measured ratio to two before comparing
- **Several failures at once**: report all of them, not only the first

## Execution plan
1. Merge `origin/main` into the branch
2. `src/styles/base.css`: dark `--color-row-hover` to `rgb(255 255 255 / 14%)`. The light value stays at 13% (lowest ratio 1.33)
3. Add `src/styles/themeContrast.test.ts`, with the color helpers in the same file since nothing else uses them. Read `base.css` with `readFileSync(new URL('./base.css', import.meta.url), 'utf8')`, as `src/shared/plainJson.test.ts` does. Collect all problems in one array and expect it to be empty
4. `feature-map.md`, "Row hover" entry: 14% white on dark themes, and name the test
5. Prove that the test can fail. Make each change, see it fail, undo it, and list the results in the PR:
	- light `--color-row-hover` at 5%, then dark at 5%
	- each `--color-row-hover` declaration removed
	- `themeList` replaced by an empty list
	- a listed ratio raised, which stands in for a color that got worse
	- a list entry removed, and an entry added for a passing theme
6. Run `bun run typecheck` and `bun run test`

CI needs no change: it already runs `bun run test`.

## Acceptance criteria
- [x] All 17 themes are covered, each with the row hover value of its type
- [x] Every change in step 5 makes the test fail with a message that names the cause
- [x] The test passes with the 23 entries above and no others
- [x] Dark `--color-row-hover` is 14%

## For Design
Only the dark row hover changes, by one percentage point, in every dark theme. It lifts hc-dark on `surface` from 1.31 to 1.35. Confirm 14%; no new layout, control or text.

## Decisions
- PRD needed: the ticket left open what happens to a listed color that gets fixed, and how rounding and unknown color formats are handled
- Design needed: the 14% changes how hovered rows look in dark themes
- A listed color that now passes fails the test until its entry is removed. Otherwise it could drop back to the old ratio unnoticed. This also lets #464 show it is done with an empty list
- One entry per theme and token, not per surface, because the ticket says the lower of the two counts
- Hover, row hover and selection are also measured on `surfaceOverlay`, which the ticket didn't list (Merge Request Review): it is the background of Settings and of the filter and theme menus, where `--color-hover` is invisible in gruvbox and theme-plus (1.00). The same 23 pairs fail, some with lower ratios
- Proof by breaking things once, listed in the PR, instead of permanent tests of the test
- A surface or accent that is semi-transparent also throws: its real color depends on what is behind it, so the ratio would be wrong

## Out of scope
- Fixing the listed colors (#464). If #464 overrides a token in `base.css`, it must make the test read that override, since the test takes these tokens from the package
- App icon at small sizes (#307)
- Tokens not in the table above

---

# Design: #349 dark row hover

Confirmed: dark `--color-row-hover` is `rgb(255 255 255 / 14%)`. Light stays `rgb(0 0 0 / 13%)`. No new layout, control, text or motion.

Screenshot: `Design 1.png` (attached to the ticket) shows a row not hovered, at 13% and at 14% in all 15 dark themes.
It is rendered from the theme package's colors. No Stitch screen: generating one in project `11619235795664756494` timed out, and it would not show a one-point change more exactly.

- Hover against its background: every dark theme passes 1.32. Lowest is hc-dark at 1.35, up from 1.31
- Row text on the hovered background loses at most 0.5 of its ratio, and no theme newly drops below 4.5:1. bear comes closest, at 4.94 on `surface`
- Row text in solarized-dark (3.21 to 3.10) and theme-plus (4.34 to 4.20), both on `surface`, was already below 4.5:1 at 13%. Row text is not one of this ticket's tokens, so neither goes in the test's list

## For Design Match Review
- Hover an unselected workflow in Settings > Workflows in Dark High Contrast, one other dark theme and one light theme
- A selected row keeps the accent color when hovered
