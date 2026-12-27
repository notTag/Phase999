# PRD — #337 Update suggested models to the latest

Branch `t337-review-available-models` · worktree `.worktrees/t337`

## Verdicts
- PRD required: yes, short. Which ids to add or drop needed research
- Next lane: In Development. Only the option values in existing dropdowns change; no new UI (Next Lane rule 2)

## What we're building
A refresh of the hardcoded model suggestions, and Claude Code's default model, in `src/shared/agents.ts`.

## Who it's for
Anyone picking a model in Auto Run, Lead Orchestrator settings, or the ticket and lane pickers, above all those with no API keys saved, who get little or no live detection.

## Problem it solves
- The newest Opus and Sonnet are missing, and Auto Run starts on the previous Opus
- Codex still suggests two models that retired on 2026-12-23

## How it should work

### Final lists
| Agent | Remove | Add | Keep |
|---|---|---|---|
| Claude Code | `claude-opus-5-5`, `claude-sonnet-5-5` | `claude-opus-5-6`, `claude-sonnet-5-6` | aliases, `claude-fable-5-2`, `claude-haiku-5-5` |
| Codex | `gpt-5.6-sol`, `gpt-5.6-terra` | none | the other nine, including `gpt-5.6-luna` |
| Hermes | `anthropic/claude-opus-5-5`, `anthropic/claude-sonnet-5-5` | `anthropic/claude-opus-5-6`, `anthropic/claude-sonnet-5-6` | `openai-codex/gpt-6.3-astra`, `gemini/gemini-4-neon` |
| opencode | `anthropic/claude-opus-5-5`, `anthropic/claude-sonnet-5-5`, `openai/gpt-5.6-sol` | `anthropic/claude-opus-5-6`, `anthropic/claude-sonnet-5-6`, `google/gemini-4-carbon`, `google/gemini-helium` | the rest, including `opencode/big-pickle` |

- `DEFAULT_AGENT.defaultModel` becomes `claude-opus-5-6`
- New ids take the position of the ones they replace; the two Gemini ids sit next to `google/gemini-4-neon`
- `openai/gpt-5.6-sol` still works with an OpenAI API key. It goes because Codex retired it and `gpt-6.2-sol` replaces it; free text still accepts it

### Evidence (checked 2026-12-27)
- Claude: the models overview on platform.claude.com lists exactly these four as the latest models
- Codex: `~/.codex/models_cache.json`, fetched the same day, hides 5.6 Sol and Terra with `retirement_at` 2026-12-23. It lists the nine kept ids and no others
- OpenAI API: none of the kept ids is on the deprecations page
- Gemini: the models page lists `gemini-4-carbon`, `gemini-4-neon` and `gemini-helium` (released 2026-12-18), none with a shutdown date
- opencode: every kept or added id was seen in the models.dev catalog, from which opencode builds its model list

### Not verified
- `opencode models` was killed (exit -9, no output) on this machine, so opencode ids were checked against models.dev only
- The static catalog in the Hermes installed here has the 5.5 Claude ids but not 5.6. Whether Hermes rejects ids missing from it was not tested

## Existing behaviour to preserve
- Detected ids are still appended after the built-ins, without duplicates. With an Anthropic key set, the 5.5 ids can therefore still appear, which is correct because they are still served
- Models already saved on tickets, lanes or settings are not migrated
- A saved agent still replaces the built-in with the same id

## Tests
`src/shared/agents.test.ts`:
- The "defaults Claude Code to Opus 5.5" test: title and three assertions move to 5.6
- The "suggests models per agent" test: the Claude Code assertion moves to `claude-opus-5-6`

Ids used as arbitrary data in `modelDetection.test.ts` and elsewhere stay.

## Acceptance criteria
- Each built-in list matches the table above
- With no API keys, no dropdown offers an Opus or Sonnet 5.5 id
- Auto Run starts on `claude-opus-5-6` when neither the lane nor the board defaults have a saved model
- One Hermes run with `-m claude-opus-5-6 --provider anthropic` is tried if Hermes has Anthropic credentials here; the PR states the result, or that it was not tested
- The PR lists the ids added and removed per agent
- `bun run test` passes

## Out of scope
- Changing live detection
- Migrating saved model ids
- Fixing the opencode install on this machine

## Open questions
None.
