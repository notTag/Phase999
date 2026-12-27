# PRD — #332 Split the Board view into its own chunk

## What
Load the Board view on demand instead of shipping it in the startup bundle. The renderer goes from one JS chunk to two: startup code (Dashboard + shared) and Board.

## Who it's for
- Developers of this app: a clean `vite build`, so a real new warning stands out
- Users of `bun run web`: less JS before the Dashboard appears
- Desktop users: no intended change (bundle loads from local disk)

## Problem
`vite build` warns that a chunk is over 500 kB. Both routes in `src/main.ts` are imported eagerly, so the Dashboard also loads all Board code.

## Evidence
Probe build of the one-line route change, 2026-12-27, on 0dc3f8d. Source restored afterwards; the app itself was not run.

| Build | Startup JS | Board JS | Over-500 kB warning |
|---|---|---|---|
| Before (desktop, from ticket) | 523.42 kB (177.02 gzip) | — | yes |
| After, desktop | 320.91 kB (113.48 gzip) | 206.48 kB (66.50 gzip) | no |
| After, web | 327.93 kB (115.45 gzip) | 206.48 kB (66.50 gzip) | no |

A small `BoardView-*.css` (1.69 kB) is also split out by Vite automatically.

## How it should work
1. In `src/main.ts`, drop the static `BoardView` import and use `component: () => import('./views/BoardView.vue')`. Dashboard stays eager: it is the landing page.
2. No `vite.config.ts` change. The route split alone clears the limit, so no `manualChunks` and no `chunkSizeWarningLimit`.
3. While the Board chunk loads, vue-router keeps the current view on screen. Opening a project from the Dashboard therefore shows the Dashboard until the Board is ready. No spinner.
4. A reload directly on a board URL has no previous view to keep; the Board appears once its chunk arrives. Acceptable: the page is already blank while the startup bundle loads today.
5. If the chunk fails to load, say so. This failure is new: rebuilding web output while a tab is open changes the chunk's hashed name, the server answers 404, and the click would do nothing. Use `router.onError` to put a message in the projects store's `error`, which the existing `MessageBanners` shows, e.g. "Could not open that page. Reload the app and try again." Do not auto-reload: it can loop, and can discard unsaved text. The message clears once a page opens. With no page mounted yet (direct load of a board URL), `App.vue` renders the banner itself.

## Acceptance criteria
- [x] `bun run build` prints no chunk-size warning and emits a separate `BoardView-*.js`
- [x] `vite build --mode web` (the build step of `bun run web`) does the same
- [x] Packaged app (`file://`, base `./`): Board opens, no console or CSP errors
- [x] Dashboard → Board → Dashboard works in dev, packaged and web; no blank screen between views
- [x] Reloading on a board URL opens that board
- [x] Board and ticket modal look the same as before (CSS order can shift when a stylesheet is split)
- [x] With the Board chunk missing, clicking a project leaves the Dashboard up and shows the error banner
- [x] Settings still closes on navigation (`closeSettingsOnNavigation`)
- [x] `bun run typecheck` and `bun run test` pass

## How to verify
- Packaged check: follow `docs/packaged-smoke-test.md`, on an isolated copy of the database
- Missing-chunk check: run the web build, open the Dashboard, delete `out/web/assets/BoardView-*.js`, click a project

## Out of scope
- Vendor chunk splitting, bundle analyzer, CSS splitting
- Lazy-loading individual modals
- Shrinking app code or shared stores
- Prefetching the Board chunk; add only if opening a board feels slow

## Design
Not needed: no new UI. The failure message reuses the existing banner.

## Branch / worktree
- Branch: `t332-bundling-chunks-too`
- Worktree: `/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t332`

## Open questions
None
