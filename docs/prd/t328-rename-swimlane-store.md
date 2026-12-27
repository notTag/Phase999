# #328 — Rename Swimlane Store to Published Swimlanes

## What
Copy-only rename: the "Swimlane Store" heading in Settings → Workflows becomes "Published Swimlanes", and no user-facing text says "Swimlane Store" anymore.

## Who
Anyone using Settings → Workflows to publish, add or update shared lanes.

## Problem
The section sits right under "Published Workflows" and lists the same kind of thing (published, versioned, linkable copies). "Store" suggests something different, so the two names should match.

## How it should work
- Heading: `Published Swimlanes` with the same ⓘ InfoTip, same text (`STORE_INFO` unchanged).
- Publish button tooltip on an unpublished lane (Lane settings): `Copy this lane and its prompts to Published Swimlanes and link it`. Not in the ticket's list; it is the only other user-facing "Swimlane Store".
- Generic "the store" wording in tooltips/aria-labels (Delete, Restore, Get update, "The store has a newer version") stays. Published Workflows uses the same wording, so it stays consistent.
- feature-map.md: replace "Swimlane Store" with "Published Swimlanes" at lines 318, 634, 636.

## Changes
| File | Change |
|---|---|
| `src/components/SwimlaneStoreSection.vue:156` | heading text |
| `src/components/SwimlaneStoreSection.test.ts:69` | heading regex expects `Published Swimlanes` |
| `src/components/board/lanePublishButton.ts:18` | tooltip text |
| `src/components/board/lanePublishButton.test.ts:14` | expected tooltip |
| `feature-map.md:318,634,636` | name |

## Acceptance
- [ ] Heading reads "Published Swimlanes", ⓘ tip unchanged
- [ ] No match for "Swimlane Store" outside `docs/` and `Design/`
- [ ] feature-map.md uses the new name
- [ ] Tests pass

## Out of scope
- Historical docs (`docs/prd/*`, `docs/bugs.md`, `Design/*`)
- CSS classes, ids (`swimlane-store-title`), component/file names, store, IPC (`lane-store:*`) and DB (`lane_store`) names
- Section behavior

## Design
Copy-only; layout, spacing and the ⓘ tip are unchanged. The new heading is about as long as "Published Workflows" above it, so no wrap risk at the 480px minimum width.

## Source
Follow-up to #322 (PR #351).

## Branch / worktree
`t328-rename-swimlane-store` at `/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t328`
