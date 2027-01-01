# PRD — Ticket #311: Strip the IPC error prefix in one place

Branch `t311-strip-the-ipc`, worktree `.worktrees/t311`.

## What we're building
One wrapper in the desktop preload that every IPC call goes through. It removes Electron's `Error invoking remote method '<channel>': Error: ` from a failed call, so the renderer only ever receives the message itself.

## Who it's for
- Users of the desktop app, who see the raw prefix in error banners today.
- Developers, who have to remember to strip it in every catch block.

## Problem
Each fix so far (#239, #263, #309, #383) cleaned one spot. Any catch block that forgets the helper shows the raw text again. 12 places still do.

## How it should work

| Failed call | Message today | Message after |
|---|---|---|
| `throw new Error('Disk full')` | `Error invoking remote method 'x': Error: Disk full` | `Disk full` |
| `throw new TypeError('Bad id')` | `Error invoking remote method 'x': TypeError: Bad id` | `TypeError: Bad id` |
| `throw 'boom'` | `Error invoking remote method 'x': boom` | `boom` |

Successful calls, arguments and return values don't change. Neither does the browser build, which has no prefix.

## Execution plan

### 1. Preload (`electron/preload.cts`)
Add above `invokePlain`:

```ts
// Electron puts this before the message of every failed ipcRenderer.invoke.
const INVOKE_ERROR_PREFIX = /^Error invoking remote method '[^']+': (Error: )?/

const invoke = async (channel: string, ...args: unknown[]) => {
  try {
    return await ipcRenderer.invoke(channel, ...args)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(message.replace(INVOKE_ERROR_PREFIX, ''))
  }
}
```

- `invokePlain` calls `invoke` in both branches. Keep the branches: a call without a payload must still send no argument.
- The 19 direct `ipcRenderer.invoke` calls become `invoke`, with the same arguments. Don't move them to `invokePlain`: `toPlainJson` would break the `Uint8Array` of `saveTicketImageBytes`.
- `channel` is a `string`, because most direct channels are desktop-only and not in `IPC_CHANNELS`. Don't add them there. `invokePlain` keeps `IpcChannel`.

### 2. Helper
- Replace `src/shared/ipcError.ts` with `src/shared/errorMessage.ts`, exporting `errorMessage(error: unknown)`: the message of an `Error`, otherwise `String(error)`. No stripping.
- Rename every `ipcErrorMessage` import and call under `src/` (21 files). Keep the calls: a caught value is `unknown` and still has to become text. Only the stripping was redundant.

### 3. Raw copies
All 12 come from bridge calls or can (checked). Use `errorMessage(error)` in each:

| File | Places |
|---|---|
| `src/stores/projects.ts` | `ensureLaneMarkdownFiles`, `loadState`, `refresh`, `pickDirectory`, `openIn`, `loadReadme` |
| `src/components/MetricsPanel.vue` | loading metrics, generating the report |
| `src/components/board/LaunchQueue.vue` | `leaveQueue` |
| `src/components/machines/MachineSettings.vue` | delete the local `messageOf`, which has two callers |
| `src/views/BoardView.vue` | `trashLanePromptFolder` |
| `src/views/DashboardView.vue` | `loadCardMetrics`; drop the local `errorMessage` constant, which would shadow the import |

### 4. Comments and docs
- `src/shared/github.ts`: the comment on `isGithubUnreachableError` says IPC rewraps errors. Reword it: the match is by substring because the outage message is followed by the HTTP status. Keep the matching itself.
- `docs/bugs.md`, first Found Pattern: say #311 fixed it and where.
- `feature-map.md` line 234 stays true. Add that the preload removes the prefix for every call.

### 5. Tests
- `electron/preload.test.ts`: let `loadDesktopBridge` take a fake `ipcRenderer`. Cover:
  - a rejected `invokePlain` method (`getProjectState`) and a rejected direct one (`releaseStatus`) give only the message
  - the cases from `ipcError.test.ts`: with `Error: `, without it, `TypeError: Bad id`, and a message that only mentions the prefix later
  - `findInPage` passes its three arguments on, and `saveTicketImageBytes` passes the same `Uint8Array` on
  - the preload source contains `ipcRenderer.invoke(` exactly once
- Replace `src/shared/ipcError.test.ts` with a small `errorMessage.test.ts`: an `Error`, and a thrown string.
- `src/shared/github.test.ts`: reject with the clean message in the 4 prefixed cases. Delete "strips the IPC wrapper from every other GitHub error", which then repeats the test above it.
- Use clean messages in the other mocks: `HardwareAccelerationSetting` (2), `ReleaseDialog`, `agentRuns` (2), `closeSession`, `githubSync`, `launchRetries`, `projects`, and `offlineError` in `projectsApiMock.ts`.

### 6. Check in the running app
Use the test app (`bun run test-app --ticket 311 --no-agents`), not the user's app. To make a call fail, add a trigger to the test database that refuses ticket updates, as #350 did (`docs/dbQueryList.md`), then edit a ticket title. The banner must show the message without the prefix. Drop the trigger, close the test app, and log the queries.

If that is blocked, `phase999.releaseStatus('/nope')` or any other failing call from the page's console shows the same thing. If neither works, list it as not done in the PR: the spike below already covers the crossing.

### 7. Before the PR
Run `bun run typecheck`, `bun run test` and `bun run build`. Search `src/` and `electron/` for `ipcErrorMessage` and `Error invoking remote method`. Only the preload and its test may still have the second one.

## Cases

| Case | Expected |
|---|---|
| Message that mentions the prefix further in, such as an agent log | Unchanged: the pattern only matches at the start |
| Message over several lines | All lines kept |
| `new Error('')` in the main process | Shows `Error`, as today. Out of scope |
| Channel with no handler | `No handler registered for 'x'` |
| Argument that can't be cloned | `An object could not be cloned.` Electron adds no prefix, so nothing is stripped |
| Offline, outage and rate-limit checks on GitHub errors | Still match: they look for a substring |
| Messages built around an error, such as `Couldn't save: …` | Same text as today |
| Error stack | Starts in the preload. No code reads it |
| Agent runs saved earlier with the prefix in their text | Unchanged. Out of scope |
| A new bridge method that calls `ipcRenderer.invoke` directly | The source test fails |

## Checked with real Electron
A throwaway app on Electron 35.7.5 (sandboxed preload, context isolation) ran this wrapper on 2027-01-01. After `contextBridge`, the page received an `Error` with the clean message for all three rows of the first table, a multi-line message, an empty one and a missing handler. A `Uint8Array` and a second argument arrived intact.

## Acceptance criteria
The ticket's list stands.

## Decisions
- PRD needed: the change touches about 35 files and the ticket left the helper's name and the handling of each raw copy open.
- Design not needed: existing error banners show the text they were meant to show. No layout, control or wording changes.
- The helper is called `errorMessage`, in `src/shared/errorMessage.ts`. It no longer has anything to do with IPC.
- `error instanceof Error ? …` copies under `electron/` stay. They run in the main process and never see the prefix.
- The wrapper throws a new `Error` and doesn't edit the caught one. Other fields on the error don't survive IPC anyway.
- A source test guards the single call, not a lint rule: one assertion in a test that already reads the file.
- The pattern has no comment in the preload, unlike the sketch above: the lane's rules ask for none, and `INVOKE_ERROR_PREFIX` names it.
- The running-app check used `openIn` with an unknown target for the banner, plus one refused ticket update and two direct calls from the page: together they cover both call paths.
- The comment on `isGithubUnreachableError` is removed, not reworded: the review lane asks for no comments, and the outage test name already says the match allows for the HTTP status.
