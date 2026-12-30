# Evals — lane agent prompts

Two tiers check that a lane prompt still does its job after an edit.

## Static — part of `bun run test`
- `static/lint.test.ts` — every `SwimlaneAgentPrompt/**/*.md`: names only lane ids on `fixtures/board.json`, no SQL, no hard-coded real DB path; assembled prompts never start with `-`.
- `static/snapshots.test.ts` — `ticketAgentPrompt` per prompted lane × 4 ticket variants. A prompt edit shows as a snapshot diff; accept it with `bunx vitest run evals/static -u`.
- `static/lanePrompts.test.ts`, `static/extraArgs.test.ts` — which prompt and which permissions a behavioral run gets. Neither reads the live board.
- `static/apiHarness.api.test.ts` — the API-mode harness itself, with CLI calls in place of an agent. Runs when `TEST_DATABASE_URL` is set.

## Behavioral — `bun run eval` (opt-in, real agent runs, costs tokens)
Each case runs the lane's real agent against a throwaway world: fixture git repo with a local bare `origin`, temp Phase999 tracker, stubbed `gh` / `osascript` / `mise`. Each run is graded twice:

1. **Outcome (deterministic):** end lane, move count (on SQLite a trigger logs every lane change; on the API, lane visits minus the first), required fields, required stub calls.
2. **Quality and process (LLM judge, `judge.ts`):** runs only when the outcome passed. Claude grades the case's `rubric` against the evidence: ticket before and after, new git commits, stub log (including `--body-file` PR bodies), the agent's full tool-call trajectory from stream-json, and its final message. Every criterion must pass. A criterion the judge skips or garbles counts as a fail.

A run passes only if both pass. Per-criterion verdicts with reasons go into the results JSON. Failing runs also store their trajectory.

| Env var | Default | Meaning |
|---|---|---|
| `EVAL_LANE` | all | Only cases under `fixtures/cases/<lane>/` |
| `EVAL_RUNS` | 3 | Runs per case; pass at ≥ ⌈2N/3⌉ |
| `EVAL_BACKEND` | `sqlite` | `api` runs each case on the Go API. Needs `TEST_DATABASE_URL` and Go |
| `EVAL_AGENT` | `claude-code` | Agent id from the app's agent list |
| `EVAL_EXTRA_ARGS` | see [Permissions](#permissions) | Appended to the agent's headless args, split on spaces. Replaces the default; empty means production args only. `{cli}` becomes the run's CLI path |
| `EVAL_KEEP` | off | `1` keeps sandboxes; failing runs report their path |
| `EVAL_JUDGE` | on | `0` skips the LLM judge (outcome checks only) |
| `EVAL_JUDGE_MODEL` | CLI default | Passed to the judge as `--model` |

```sh
EVAL_LANE=prd EVAL_RUNS=1 bun run eval
EVAL_EXTRA_ARGS='' bun run eval  # the Run button's own permissions
```

### Lane prompts

Each case gets the prompt a live agent would get for its lane, matched to the live board by lane id:

- Lane on the live board with a saved prompt: the saved prompt, then the lane's markdown file as "Additional context". A file that is empty, missing or equal to the saved prompt adds nothing.
- Lane not on the live board, or its saved prompt blank: the committed file named in `fixtures/board.json`.
- No live board on the machine: committed files for every lane.
- App set to the API and the API can't be reached: the run stops with the error.
- Prompt or file names the real ticket database's folder, and the app doesn't swap it for the sandbox one: the case fails before its agent starts.

The live board is read from the backend the app is set to use. Only the saved prompt and the file's location come from it. Lane ids, names, next lanes, rules and Full auto stay in `fixtures/board.json`, because the cases' expected lanes depend on them. The markdown file is read from the checkout running the evals, so a file edited on a branch can be graded there. `promptSource` in the results JSON says which one each case used.

### Permissions

With `EVAL_EXTRA_ARGS` unset, Claude gets `--allowedTools` for `git`, `gh`, `osascript`, `mise`, a few `rtk` commands and the tracker: `sqlite3` and `/usr/bin/sqlite3` on SQLite, the run's CLI path on the API. The `rtk` ones (`git`, `gh`, `ls`, `read`, `grep`, `wc`) are there because the RTK hook rewrites `gh …` to `rtk gh …`; the stubs still answer, since `rtk` resolves `gh` from PATH. Plain `rtk` is not allowed, because `rtk proxy` runs any command, including the real `/usr/bin/osascript`. Other agents get no default, because `--allowedTools` is a Claude flag.

Setting `EVAL_EXTRA_ARGS` replaces that default. An empty value leaves the Run button's own args (`-p --permission-mode acceptEdits`), which don't let headless Claude run `sqlite3`, `git` or `gh`, so cases that must move a ticket can fail.

### On the API

Each run gets its own Postgres database, server and token, all removed afterwards. The agent gets a launcher as its CLI path, so it never sees an address or a token. Without `TEST_DATABASE_URL` the run stops; it never falls back to SQLite.

```sh
export TEST_DATABASE_URL=postgres://phase999:phase999@127.0.0.1:55432/phase999
EVAL_BACKEND=api bun run eval
```

Results: a table on stdout plus `results/<timestamp>.json` (gitignored). The real tracker is guarded: any row with the eval ticket number (9046) or a sandbox project path fails the case. That covers the real SQLite files, and the real API too when the app is set to use one, which must then be running.
