# Phase999

Phase999 is a macOS desktop app for people who run coding agents, such as Claude Code or Codex, from the command line. Each project gets a ticket board, each lane has its own agent prompt, and Phase999 starts an agent for each ticket and can move finished work on to the next lane. The agents run in your own terminal with the CLIs you already use.

![A Phase999 board with tickets in six lanes. Green dots mark tickets with a running agent.](docs/images/board.png)

## Features

**Run agents**

- **One agent per ticket.** Auto Run on a lane starts an agent for every ticket in it, in terminal tabs (Warp, Ghostty, iTerm2 or Terminal) or in the background. Each ticket gets its own git worktree and branch, unless you turn worktrees off for the lane.
- **Start queue.** The app starts 3 agents at a time by default and queues the rest.
- **Supported agents.** Claude Code (the default), Codex, Hermes and opencode. Custom agents work too, but there is no screen for adding one. Choose the agent and model per board, lane or ticket. A lane can also run a script instead of an agent.
- **Remote machines.** Run a lane's or a ticket's agents on another machine over SSH. The repo is cloned there if the path you give doesn't exist yet.

**Hand work on**

- **Lane orchestrators.** An agent that watches one lane, follows its tickets and closes their tabs once they have moved on.
- **Lead orchestrator.** One optional agent per board, above the lane orchestrators.
- **Full auto.** When a ticket finishes in a lane, it moves to its next lane and that lane's agent starts. Runs only where both the ticket and the lane have it on.
- **Next Lane rules.** Send tickets to different lanes based on rules in plain language. The lane's agent reads the rules and picks the lane.
- **Questions.** Agents on this Mac ask you in the app, and your answer goes back to the agent that asked.

**Organize**

- **Workflows.** A workflow is a named set of lanes with their settings and prompts. Switch a board between workflows, or publish a workflow or a single lane so your other boards can use it and pick up later versions.
- **Dashboard.** Point the app at the folders where you keep your work to see each project's status, priority, notes, README and GitHub stats.
- **GitHub issues.** Import open issues as tickets. Importing again skips the ones you already have.

[feature-map.md](feature-map.md) describes every feature in detail.

## Prerequisites

- macOS. Development may work on other platforms.
- Node.js 22.18 or later
- Bun. npm can install the dependencies, but some scripts call `bun`.
- git, and the CLI of at least one [supported agent](#features), to run agents

The optional [API server](#api-server) also needs Go and Docker.

## Setup

```bash
git clone https://github.com/notTag/Phase999.git
cd Phase999
bun install
```

Then start the app with `bun run dev`.

## Development

Start the Vite dev server and Electron together with hot reload:

```bash
bun run dev
```

The launcher prints the dev server URL, then Electron opens once the server is ready. You don't need to set any environment variables.

Each checkout gets its own port, the same one every run, so two worktrees can run `bun run dev` side by side:

- Main checkout: `5173`
- Linked worktree: a port from `5200` to `5899`, picked from a hash of the worktree path
- Override: `PHASE999_DEV_PORT=5199 bun run dev`

If the port is taken, `bun run dev` stops with an error instead of moving to another port. Quitting the app (Cmd+Q or closing the last window) or pressing Ctrl+C stops both Vite and Electron and frees the port.

## Production build

Build the renderer and Electron main process:

```bash
bun run build
```

Typecheck, renderer and main process build in parallel. If nothing changed since the last build, it skips all three. `bun run build --force` always rebuilds; `dist` and `release` use it.

To debug the build locally, run it with Electron:

```bash
bun run build
bun run start:dev
```

Create a signed, notarized macOS `.dmg` and `.zip`:

```bash
APPLE_KEYCHAIN_PROFILE=notary bun run dist
```

`dist` needs notarization credentials (see [Notarization credentials](#notarization-credentials))
and stops before building without them. A build that is signed but not
notarized opens on your Mac but shows "Phase999 is damaged" on any other.
After the `.app` is notarized, the `.dmg` is also submitted to `notarytool` and
stapled, so it opens offline on a machine that has never seen it.

To test the packaged app on this Mac, sign it but skip notarization, the `.dmg` and the `.zip`:

```bash
bun run dist:local
```

The first run packages Electron. After that, code edits are swapped into the existing `.app`, and an unchanged app is left alone. Never ship this build.

For a quick local package with no signing or notarization:

```bash
bun run build
CSC_IDENTITY_AUTO_DISCOVERY=false bunx electron-builder --mac --dir
```

You'll find the files in `dist/`. To open the packaged `.app`:

```bash
bun run start:prod
```

Before a release, run through the [packaged app smoke test](docs/packaged-smoke-test.md).

## Web app

The same Vue app also runs in a browser, served by a small local Node server:

```bash
bun run web
```

This builds the renderer in web mode into `out/web/`, compiles `electron/`, and
starts `electron/web/server.ts`. Open the URL it prints, `http://127.0.0.1:5174`
by default. Set `PHASE999_WEB_PORT` to use another port; if the port is
taken the server exits with a message instead of picking one.

- Local only. The server listens on `127.0.0.1` and refuses requests whose `Host`
  or `Origin` isn't its own, because it can launch terminals and agents.
- Same database as the desktop app (`PHASE999_USER_DATA` overrides it, same
  as the desktop app). Both can run at the same time; each browser tab and the
  desktop app see each other's writes within about 10 seconds.
- Runs on Node 22, not Bun: `node:sqlite` doesn't load under Bun.
- **+** → **Add Project Path** opens the macOS folder chooser from the server. It can open behind
  the browser; the Dirs window also takes a typed absolute path.
- ⌘F is the browser's own find. Auto-update, the application menu and the native
  title bar are desktop only.

## API server

A local Go server over Postgres, in `server/`. It is not packaged with the app or started by it. SQLite stays the default; [a config file](#running-the-app-on-the-api) switches the app to the server. Needs Go 1.27 and Docker.

```bash
cd server
docker compose up -d --wait
export DATABASE_URL=postgres://phase999:phase999@127.0.0.1:55432/phase999

# Optional: copy the app's data first, into an empty database. The app can stay open.
go run . migrate-sqlite "$HOME/Library/Application Support/Phase999/phase999.sqlite"

go run . serve
```

| Variable | Default |
|----------|---------|
| `DATABASE_URL` | None, required |
| `PHASE999_API_PORT` | `7338`, always on `127.0.0.1` |
| `PHASE999_USER_DATA` | `~/Library/Application Support/Phase999`, where the server creates `api-token` |

- `GET /v1/health` reports the schema version. Every request needs `Authorization: Bearer <contents of api-token>`.
- Endpoints are listed in `server/internal/api/routes.go`. Projects are named by path, in the query or body.
- `GET /v1/state` is a full load, and `POST /v1/state/changes` saves a set of changed rows, all or nothing.
- `GET /v1/events` is a Server-Sent Events stream. `ready` comes first, then `change` with the project and the writer's `X-Client-Id`. No project means reload everything. Rows changed directly in Postgres send no event.
- Taking lanes or a workflow from a store is two calls to the same endpoint. The first returns the prompts and a `revision` and saves nothing. The caller writes the prompt files, then sends the request again with `revision`, the text it read back in `written`, and any new `paths`. A `409` means something changed in between.
- `migrate-sqlite` only reads the SQLite file. It copies everything or nothing, and each refusal says how to fix it.
- `docker compose down` stops Postgres and keeps its data; add `-v` to delete the data too.

### Running the app on the API

In this mode agent prompts give the [Go ticket CLI](#go-ticket-cli)'s commands in place of `sqlite3`, and say that the SQLite file is not live.

1. Build the server and start it (above), with the data folder the app uses.
2. Save `backend.json` in that folder, next to `launch-settings.json`:

   ```json
   { "backend": "api", "url": "http://127.0.0.1:7338", "cliPath": "/absolute/path/to/server/server" }
   ```

3. Quit and reopen the app, or restart `bun run web`. The file is read once at launch.

| Field | Value |
|-------|-------|
| `backend` | `sqlite` or `api`. No file means `sqlite`, and `sqlite` ignores the other fields |
| `url` | `https`, or `http` on this Mac only, because every request carries the token |
| `cliPath` | Full path to the built server binary, which is also the [Go ticket CLI](#go-ticket-cli) |

- The token comes from `api-token` in the same folder, never from the config.
- A broken config, an unreachable server, a rejected token or another schema version stops the launch with the reason. The app never falls back to SQLite, and never opens or creates the SQLite file in this mode.
- If the server stops while the app runs, actions fail with a notice. The app reconnects by itself and reloads.
- `bun run pt` and `bun run set-version` run the CLI at `cliPath`. It only reaches a server on this Mac.
- Agent prompts name `cliPath` too. With another port or data folder than the defaults, the app writes a small launcher that sets both, `ticket-cli` in its data folder, and prompts name that one.
- With a `url` the CLI can't reach (`https`, or `[::1]`), or no runnable file at `cliPath`, no agent or orchestrator starts, and a notice says why.
- Prompts saved with a typed-in `sqlite3` query, and any `CLAUDE.md` that teaches one, are not rewritten. The "not live" lines tell agents to use the CLI instead.
- `bun run test-app` and `bun run scale-test` still copy the SQLite file, which is out of date in this mode.
- **Backups:** the app's snapshots are SQLite only, so both backup items in the File menu are disabled. Use `pg_dump`: `docker compose exec postgres pg_dump -U phase999 phase999 > backup.sql`, from `server/`.
- **Going back to SQLite:** set `"backend": "sqlite"` or remove the file, then relaunch. The SQLite file is as you left it, so it lacks everything you changed on the API. Nothing copies those changes back.

Run the Go tests, which create and drop their own databases:

```bash
TEST_DATABASE_URL=postgres://phase999:phase999@127.0.0.1:55432/phase999 go test ./...
```

`scripts/ticket-cli-suite.mjs` holds the tests both ticket CLIs must pass. `bun run test` runs them against `pt`. Run them against the Go CLI from the repo root:

```bash
TEST_DATABASE_URL=postgres://phase999:phase999@127.0.0.1:55432/phase999 bun run test:go-cli
```

With `TEST_DATABASE_URL` set, `bun run test` also runs the storage, handler, web server and eval harness tests against the API. Each test file gets its own database, server and token folder. Without it those runs are skipped, except in CI, where they fail.

### Go ticket CLI

The server binary is also a ticket CLI that talks to the running server. It reads and writes Postgres, so the app only shows its changes when it [runs on the API](#running-the-app-on-the-api). Agents keep using [`bun run pt`](#ticket-cli), which runs this CLI in that mode.

```bash
go build -o server . && ./server --help
```

It takes `pt`'s commands and options, and prints the same output, plus:

| Command | Description |
|---------|-------------|
| `ticket list` | Filter with `--lane`, `--watch-lane`, `--numbers 1,2`, `--search <text>` and `--limit`. `--fields` also takes `agentRun.status` and other run values |
| `ticket checklist <n>` | Print the checklist, or change it with `--add <text>`, `--done 1,3`, `--undone 2` or `--file <json>` |
| `ticket version <version> <n>...` | Set one version on many tickets, or on none if a number is missing |
| `ticket update <n> --title <t>` | Change the title |
| `ticket pr <n> --url <url> --to <lane>` | Save the pull request and move in one step |
| `lanes list --lane <lane> --fields a,b` | One lane, or any lane fields, such as `agentPrompt` |

- `--from <lane>` guards any update, not only a move.
- It reads the token from `api-token` in the `--user-data` folder and connects to `127.0.0.1` on `PHASE999_API_PORT`.

### Schema changes

After a change to `electron/storage/schema.ts`, refresh the copy they compare with (`bun run test schemaFixture -u`, from the repo root), then make the same change in `server/internal/postgres/schema.sql`. `bun run test Fixture -u` also refreshes the state and lane fingerprints the Go tests compare with.

## Releasing

The packaged app updates itself from
[GitHub Releases](https://github.com/notTag/Phase999/releases)
using `electron-updater`. On launch it checks for a newer release, downloads it
in the background, and installs it when you quit. The check is skipped in
development, and a failed check (offline, no release yet, bad signature) is
logged and ignored, so it never blocks the app from starting.

To publish an update for people who already have the app installed:

1. Bump the version with `npm version minor` (or `patch`, `major`). The updater
   only installs a higher version. npm first runs
   [the pre-bump check](#the-pre-bump-check), and changes nothing if it fails.
2. Build, sign, notarize and upload:

   ```bash
   APPLE_KEYCHAIN_PROFILE=notary bun run release
   ```

3. Open the draft release on GitHub and publish it. The updater ignores drafts.

0.15.0, the first Phase999 release, is the exception. Publish it with
`gh release edit v0.15.0 --draft=false --latest=false`, then publish the last
Project999 release, 0.14.1, marked latest. Otherwise Project999 0.14.0 apps
download Phase999 and fail to install it. Don't use the app's Release button for
0.15.0: it always marks the release as latest.

`bun run release` uploads the `.dmg`, `.zip`, the zip's `.blockmap` and the
`latest-mac.yml` update manifest to one draft release. It creates that draft
before electron-builder runs; otherwise electron-builder's parallel uploads can
each create their own. Artifact names have no spaces so the `.blockmap` name
matches the `.zip`, which differential updates depend on. The `.zip` is what the
updater downloads, so keep both targets. The
`.dmg` is left out of `latest-mac.yml` because stapling rewrites it after its
hash would have been taken.
`bun run dist` builds the same files without publishing them, so those builds
won't reach the updater.

macOS refuses an update it can't verify, so every release must be:

- **Signed** with the same Developer ID Application certificate as the installed
  app. electron-builder picks it up from your keychain automatically.
- **Notarized.** electron-builder notarizes when the `APPLE_*` variables are
  set. On its own it would only log `skipped macOS notarization` and carry on,
  so `bun run release` checks first and stops before building if no GitHub token
  can write to the repo, or the notarization variables are missing or
  incomplete. It doesn't check the signing certificate, so make sure it's in
  your keychain first.

### GitHub token

The release scripts use the first of `GITHUB_RELEASE_TOKEN`, `GH_TOKEN` and
`GITHUB_TOKEN` that is set, then `gh auth token`. So `gh auth login` is enough.
The token needs the `repo` scope, or Contents: read and write if it is
fine-grained. A variable that is set but doesn't work stops the release; it
doesn't fall back to `gh`.

### The pre-bump check

`npm version` runs `scripts/check-release-env.mjs` as its `preversion` script.
It stops before the version, commit or tag changes unless:

- the current version is not an unfinished release (tagged but not published)
- you are on `main`, level with `origin/main`
- the GitHub token can write to the repo
- the notarization credentials are complete

If a release fails after its tag, `bun run release` ends with a line on how to
finish it: open **Release…** on the Release lane in the app.

### Notarization credentials

Credentials come from the environment or the keychain and are never committed.
The default is a `notarytool` keychain profile. Set it up once per Mac:

```bash
xcrun notarytool store-credentials notary --apple-id <apple id email> --team-id RNHBB5G7H7
```

It prompts for an [app-specific password](https://account.apple.com) and stores
it in your login keychain. Then add `export APPLE_KEYCHAIN_PROFILE=notary` to
your shell profile. Check it with `xcrun notarytool history --keychain-profile notary`.

Either of these sets works instead (both `dist` and `release` accept them):

- Apple ID: `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`
- App Store Connect API key: `APPLE_API_KEY` (path to the `.p8`), `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`

## Other scripts

| Command | Description |
|---------|-------------|
| `bun run typecheck` | Run TypeScript checks for Vue and Electron code |
| `bun run test` | Run Vitest unit tests |
| `bun run start:dev` | Run the built app with Electron's development host |
| `bun run test-app [--ticket <id or #number>] [--port <n>] [--dev] [--seed <file.json>] [--no-agents]` | Launch an isolated test instance (see [Test instances](#test-instances)) |
| `bun run web` | Build the web mode and serve it at `http://127.0.0.1:5174` |
| `bun run start:prod` | Open the packaged `Phase999.app` from `dist/` |
| `bun run dist` | Build a signed, notarized `.dmg` and `.zip` in `dist/` |
| `bun run release` | Build and upload a GitHub release for automatic updates |
| `bun run set-version <version> <ticket>...` | Stamp one SemVer on tickets (`12 14 15,16`; quote a `#` prefix: `'#14'`) in this repo's board; `--project <path>` / `--db <path>` override the defaults (relative = package root) |
| `bun run pt <command>` | Read, edit, move and create tickets from a shell (see [Ticket CLI](#ticket-cli)) |

### Ticket CLI

`bun run pt <command>` in this repo, or `node <main checkout>/scripts/pt.mjs <command>` from any other repo. Needs Node 22.18 or later, but no build and no `node_modules`.

| Command | Description |
|---------|-------------|
| `ticket get <n> [--fields a,b]` | Summary, or any `Ticket` fields, e.g. `--fields description` |
| `lanes list` | Lane ids, names and positions in board order |
| `ticket move <n> --to <lane> [--from <lane>]` | Move a ticket. With `--from`, fails if it has left that lane |
| `ticket update <n> [fields] [--to <lane> [--from <lane>]]` | Fields: `--description-file` or `--append-description-file`, `--branch`, `--worktree`, `--labels a,b`, `--images-file`, `--next-lane`, `--story-points <1\|2\|3\|5\|8\|13>`, `--waits-for 1,2`, `--hold-lane <lane>`, `--request-start <lane>`. Fields and move are written together or not at all |
| `ticket pr <n> --url <url> [--state open\|draft\|merged\|closed]` | Set the PR link. A new URL without `--state` clears the old state. `merged` stamps the merge date if none is stored |
| `ticket agent-run <n> [--path a.b]` | The ticket's agent run, or one value in it |
| `ticket create --title <t> [--lane <lane>] [--description-file f] [--labels a,b] [--waits-for 1,2] [--hold-lane <lane>]` | Create a ticket, in `unassigned` by default |
| `question ask --asker ticket-agent\|lane-orchestrator\|lead --text-file f [--recommendation-file f] [--ticket <n>] [--lane <lane>] [--session <id>] [--outlives-lane true]` | Store a question for the user and print it with its id |
| `question get <id>` | The question, with its state and answer |
| `question confirm <id>` | Say the answer arrived. `changed` is `false` when there is no answer yet or it was confirmed before |
| `question withdraw <id>` | Take back an open question. `changed` is `false` when it is no longer open |

- `--project <path>` defaults to the main checkout of the current repo, `--user-data <dir>` to `PHASE999_USER_DATA` when set (a test instance's agents write to that instance), else the live app's folder. Under `bun run`, relative paths start at the package root.
- `<lane>` is an id, or a name in any case. Ids win.
- Success prints JSON and exits 0. Failure prints one line on stderr, exits 1 and writes nothing.
- An empty string clears `--branch`, `--worktree`, `--labels`, `--next-lane`, `--story-points`, `--waits-for`, `--hold-lane` and `--request-start`. `--labels` and `--images-file` (a JSON array of absolute paths inside the app's `attachments` folder) replace the whole list. Clearing `--next-lane` keeps rules that have a condition.
- `--waits-for` holds the ticket's agent from the hold lane on until those tickets are finished. The hold lane is `in-development` unless `--hold-lane` names another; a board without that lane needs one. Itself, a loop, an unknown ticket and an unknown lane are refused.
- `--request-start` stores a request for the app to start the ticket's agent, naming the lane you expect the ticket to be in. It replaces a waiting request and clears the last refusal. `ticket get` shows both as `startRequest` and `startRefusal`. The app starts the agent, or saves a refusal with the reason (#418). Lane orchestrators ask this way (#442).
- A question is `open`, `answered`, `over` or `withdrawn`. An open one is over once its ticket leaves the lane it was asked in, unless it was asked with `--outlives-lane true`, or once the ticket is deleted. Without `--lane` it gets the ticket's lane; a lane the ticket isn't in is refused. A question about the board has no `--ticket`: a lane orchestrator names its lane, the Lead names none. Text is stored exactly as the file has it. Only the user answers, so there is no command for that.
- It never migrates the database. A schema older than the checkout, or missing a column it needs, is refused; a newer one can be read but not written.

### Test instances

`bun run test-app` builds the app and starts a test copy that never touches your real data:

- Copies the live database with `sqlite3 .backup` into a scratch folder under the system temp dir, and points scans at a throwaway `projects/test-board` repo there.
- Picks a free Chrome DevTools Protocol port (or `--port <n>`), and drops any inherited `VITE_DEV_SERVER_URL`. `--dev` loads this checkout's own Vite dev server instead of `out/`; start `bun run dev` first.
- Prints one line and returns: `TEST_APP port=<port> pid=<pid> userData=<path> scratch=<path> space=<id|none>`. Stop it with `kill <pid>`, then delete `scratch`.
- Refuses to start, in the launcher and in the app, when its `userData` would be the live folder.
- `--seed <file.json>` puts your own lanes and tickets on `test-board`, and `--no-agents` stops Auto Run, Full auto and lane orchestrators from starting an agent on the copy. Starting the Lead orchestrator or clicking Resume by hand still opens a real agent. Fields and an example are in section 4.6 of `feature-map.md`.

Window placement (macOS): the instance never takes focus. `--ticket <id>` reads the Mission Control Space that ticket's run started on (`agent_run_json.spaceId`) and shows the window only on that Space. It stays hidden while you are on another Space, and shows up as soon as you switch back. A hidden window still renders, so CDP driving works. With no Space (manual launch, a run that predates this, other platforms), the window shows at once on the current Space. `PHASE999_ORIGIN_SPACE=<id>` sets the Space directly.

## Project structure

```
Phase999/
├── electron/              # Main process
│   ├── main.ts            # Window lifecycle, menu, IPC registration
│   ├── ipcHandlers.ts     # Request handling for every channel, shared by IPC and the web server
│   ├── preload.cts        # contextBridge (compiled to CommonJS)
│   ├── web/               # Local web server for the browser build
│   ├── scanner/           # Filesystem project discovery
│   └── storage/           # Storage interface: SQLite schema and repository, API client
├── src/                   # Renderer (Vue)
│   ├── views/             # DashboardView, BoardView
│   ├── components/        # Modals, settings panels, board parts
│   ├── stores/            # Pinia stores
│   ├── shared/            # Types and pure reducers, compiled into both processes
│   ├── services/          # IPC client wrapper
│   └── styles/            # Shared CSS
├── server/                # Optional Go API server over Postgres, and the Go ticket CLI
├── evals/                 # Lane prompt evals: static and behavioral
├── scripts/               # Dev, build, release and test launchers, ticket CLI
├── SwimlaneAgentPrompt/   # Lane prompts of this project's own board
├── Design/                # Design system, screenshots and mockups
├── docs/                  # PRDs, reports, release notes, smoke test
├── assets/                # App icon
├── build/                 # electron-builder resources (entitlements)
├── .github/workflows/     # CI
└── feature-map.md         # What the app does, screen by screen
```

Not in a clone, because the build creates them:

```
├── out/                   # Compiled app, from `bun run build`
│   ├── renderer/          # Vite bundle of src/
│   ├── web/               # Vite bundle of src/ for the browser, from `bun run web`
│   └── main/              # tsc output of electron/ and src/shared/
└── dist/                  # Packaged .app, .dmg and .zip, from `bun run dist`
```

## Evals

Two tiers of tests check that a lane prompt still does its job after an edit:

- **Static** — part of `bun run test`, no agent runs. Checks the committed prompt files for mistakes such as unknown lane ids, and snapshots the full prompt each lane builds, so a prompt edit shows up as a diff.
- **Behavioral** — `bun run eval`, opt-in, costs tokens. Runs the lane's real agent on a throwaway repo and ticket database. Each run is graded on its outcome first (did the ticket end in the right lane?), then by an LLM judge against the case's rubric.

[evals/README.md](evals/README.md) covers the settings, permissions and grading.

## Architecture

The app is written in TypeScript. Electron's main process handles storage, files, agent launches and GitHub requests. By default it stores data in a local SQLite file, so there's no server to run. The [Go API server over Postgres](#api-server) is an optional replacement for SQLite.

| Process | Runtime | Responsibilities |
|---------|---------|------------------|
| **Main** (`electron/`) | Node.js, ES2022/NodeNext ESM | Storage (SQLite, or the API server), filesystem scanning, agent and terminal launches, GitHub API, window lifecycle. Channel handlers live in `ipcHandlers.ts`, shared with the web server |
| **Preload** (`electron/preload.cts`) | sandboxed bridge | Exposes the renderer's API through `contextBridge`. Compiled to CommonJS (`.cts`) because sandboxed preloads cannot load ESM |
| **Renderer** (`src/`) | Chromium, sandboxed | Vue 3 UI. No filesystem or database access; everything goes through `window.phase999` IPC |

```mermaid
flowchart LR
    subgraph MAIN["Main process (electron/)"]
        M["main.ts<br/>ipcMain.handle"] --> OS["storage/ · scanner/<br/>worktrees · terminal · updates"]
    end
    subgraph WIN["BrowserWindow (sandboxed)"]
        P["Preload<br/>window.phase999"] --> R["Renderer (src/)<br/>Vue + Pinia"]
    end
    OS <--> FS[("SQLite (default) or Go API<br/>filesystem · git · terminal app")]
    R -- "calls exposed fn" --> P
    P -- "invoke('projects:scan')" --> M
    M -- "reply" --> P
    M -- "send('project-state:external-change')" --> P
    VITE["Vite dev server"] -. loadURL .-> R
    HTML["out/renderer/index.html (prod)"] -. loadFile .-> R
```

Both processes compile `src/shared/`, so the Vue components and SQLite layer use the same type definitions, including `Ticket`. This directory also holds the pure reducers for lane deletion, ticket numbering and GitHub import. The unit tests cover these reducers.

With SQLite, the main process opens the database file directly with `node:sqlite`, which is built into Electron's Node, so there's no native module to rebuild. The database runs in WAL mode with a 5 second busy timeout. A second app instance or the `sqlite3` CLI can read and write while the app is open. Each write is its own transaction, committed by SQLite.

## Data storage

SQLite is the default. The app saves its data outside the repository, in Electron's `userData` directory:

```
~/Library/Application Support/Phase999/phase999.sqlite
```

To keep the data in Postgres instead, through the optional Go API, see [Running the app on the API](#running-the-app-on-the-api). The rest of this section is about SQLite.

### Coming from Project999

The app was called Project999 before, with a different bundle id, so auto-update can't bring it over: download Phase999 from the [releases page](https://github.com/notTag/Phase999/releases) once. The first launch of the packaged Phase999 copies `~/Library/Application Support/Project999/` into the new folder, once. If the copy fails, a dialog says why and no empty board opens.

- Quit Project999 and let running agents finish first. The copy refuses to run while anything has the old database open.
- The old folder stays as a rollback copy. Its `project999.sqlite` becomes read-only, so an agent still using the old path fails instead of writing to a database nobody reads. Once Phase999 shows your tickets, you can delete Project999.app.
- macOS asks again for permission to control your terminal, and for Accessibility if you granted it.
- Saved API keys can't be decrypted under the new name. Enter them again in Settings.
- `bun run dev`, `start:dev` and `web` refuse to start until the packaged app has done the copy, unless `PHASE999_USER_DATA` is set.
- `PROJECT999_*` environment variables still work for one release; `PHASE999_*` wins when both are set.
- A folder set through `PHASE999_USER_DATA` is never migrated. If it still holds `project999.sqlite`, the app says so and quits; rename the file to `phase999.sqlite`.
- Data still under the older Project Tracker name isn't copied. Launch Project999 once first.
- To roll back: quit Phase999, move its data folder aside, run `chmod u+w` on the old `project999.sqlite`, and reopen Project999. Changes made in Phase999 don't carry back.

### Backups

Snapshots go to `~/Library/Application Support/Phase999/snapshots/`. The app takes one on launch, at most once every 24 hours, and keeps the newest 7. `File → Back Up Database Now` takes one on demand, and `File → Show Backups in Finder` opens the folder. Each snapshot is made with `VACUUM INTO`, so it includes commits still in the WAL file and is a single self-contained file.

To restore one:

1. Quit the app, and stop any agents writing to the database.
2. Copy the chosen snapshot over `phase999.sqlite`.
3. Delete `phase999.sqlite-wal` and `phase999.sqlite-shm` if they exist.
4. Relaunch the app.

### Tables

When you write file contents into a text column from the `sqlite3` CLI, wrap them as `CAST(readfile('<path>') AS TEXT)`. A bare `readfile()` returns a BLOB, which SQLite stores as-is. The app decodes BLOBs as UTF-8 when it reads them, but other tools may not.

Projects, swim lanes and tickets are stored as shared rows, so every member sees the same edits. Project membership determines who can see a project; ticket assignment records who's working on it.

| Table | Notes |
|-------|-------|
| `users` | currently one local user, with room for more in the schema |
| `projects` | keyed by absolute path |
| `project_members` | who can see a project; scanning a project adds membership |
| `swim_lanes` | ordered by `position`; `is_unassigned` flags the undeletable No status column |
| `workflows` | named lane sets per board, full lane rows in `lanes_json` (the stored copy); the active one (`projects.active_workflow_id`) is also live in `swim_lanes` (the working copy). Every lane edit is saved to both |
| `workflow_store` | published workflows shared by every board (#204): lanes without file paths or machine settings, plus each lane's prompt markdown; boards link to an entry through `workflows.store_entry_id` |
| `workflow_store_versions` | history of every published version of a `workflow_store` entry |
| `lane_store` | published single lanes shared by every board (#146, #206): the lane without file paths or machine settings, plus its prompt markdown; board lanes link to an entry through `swim_lanes.store_entry_id` |
| `lane_store_versions` | append-only history of every Publish / Republish / Restore of a `lane_store` entry; the newest row is the current version |
| `tickets` | `assignee_id` is nullable and `ON DELETE SET NULL`, so removing a user releases their tickets rather than deleting the work |
| `trashed_tickets` | deleted tickets, kept until deleted forever: the whole `tickets` row in `ticket_json` and its lane visits in `lane_visits_json` |
| `ticket_lane_visits` | one row per stay in a lane, written by triggers, for time in lane |
| `questions` | what agents asked the user, with the answer and when it was delivered |
| `project_paths` | hidden / third-party classification, shared like the project |
| `user_paths` | scan directories specific to each machine, never shared |
| `user_settings` | individual settings for each user |
| `schema_meta` | schema version, for future migrations |

There are two exceptions to the normalized schema, documented in `electron/storage/schema.ts`:

- `tickets.lane_id` isn't a foreign key. Tickets can sit in the virtual unassigned column, which only gets a `swim_lanes` row when you configure its prompt.
- Labels, checklists and agent runs are stored in JSON columns rather than separate tables.

### Scrambled text

Some Apple Silicon GPUs scramble the app's text. Uncheck **Settings → UI Settings → Use hardware acceleration** and restart. If the app is too garbled to use, quit it and force acceleration off for one launch with either command:

```bash
open -a Phase999 --args --disable-gpu
PHASE999_DISABLE_GPU=1 /Applications/Phase999.app/Contents/MacOS/Phase999
```

The checkbox is hidden while either one is active. To turn acceleration off for good without the UI, quit the app and set `"hardwareAcceleration": false` in `~/Library/Application Support/Phase999/launch-settings.json`, or save `{ "hardwareAcceleration": false }` as that file if it doesn't exist.

### Agents fail to launch when many start together

The app starts 3 agents at a time and queues the rest. On a slower Mac, lower **Settings → UI Settings → Agents starting at once**; on a faster one, raise it (1 to 10). It applies to every board on this Mac, without a restart. To see what is starting and what waits, open **Launch queue**, the last button of the view switch at the top right of a board.

### Known limits

- Ordinary edits (tickets, lanes, project notes / priority) send only the entity that changed, one IPC call each. Scans, GitHub data refreshes, scan-directory / hidden / third-party edits (including setting a project's status) and board preferences still send the whole state, which the main process diffs against the state it last handed out so it writes only what changed.
- An edit that touches several entities (a GitHub import, worktree placement after Auto Run, Move to on completion) is a sequence of per-entity writes with no transaction across them. If one fails partway the app re-reads the database, so what landed stays and the rest is dropped. Re-pulling issues skips the ones already imported.
- Changes another process makes reach the app within about 10 seconds, when the window regains focus, or when you focus a field in a ticket. The background check skips while a field has focus, so it never replaces text you're typing.
- When two writers edit the same ticket field, or the same lane, project or setting, the last write wins.
- `node:sqlite` is still experimental in Node 22 and logs an `ExperimentalWarning` at startup.
- If the database file is corrupt or can't be read, the app shows an error dialog naming the file and then quits. It never moves or deletes the file.
- Set `PHASE999_USER_DATA=<dir>` to run the app against a different `userData` folder, for example a throwaway one for testing.

[docs/storage-seam.md](docs/storage-seam.md) describes the storage interface that SQLite and the API both implement, and what its callers assume.

## Tech stack

- [Electron](https://www.electronjs.org/) — desktop shell
- [Vue 3](https://vuejs.org/) + [Pinia](https://pinia.vuejs.org/) + [vue-router](https://router.vuejs.org/) — UI, state and routing
- [Vite](https://vitejs.dev/) — dev server and bundler
- [node:sqlite](https://nodejs.org/api/sqlite.html) — SQLite built into Node, the default storage
- [Go](https://go.dev/) + [PostgreSQL](https://www.postgresql.org/) — optional API server
- [electron-builder](https://www.electron.build/) — macOS packaging

## Troubleshooting

**Dev server won't start**

`Port <port> is taken` means another process holds this checkout's dev port. Find it with `lsof -nP -iTCP:<port> -sTCP:LISTEN`, or pick another port with `PHASE999_DEV_PORT=<port> bun run dev`.

**`bun run start:dev` shows a blank window**

Run `bun run build` first. The `start:dev` script expects built output in `out/`.

**Dock or menu bar still says Electron**

Use `bun run dist` followed by `bun run start:prod`. `start:dev` runs Electron's stock development host, which macOS labels as Electron.

**Database from an older version**

Databases written by older versions (sql.js) open in place. The first launch on the new engine copies the file to `phase999.pre-wal-backup.sqlite` in the same folder before switching it to WAL mode.
