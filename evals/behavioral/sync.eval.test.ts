import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { AGENT_PROMPT_FILE_NAME, SWIMLANE_PROMPT_DIRECTORY, laneFolderName } from '../../src/shared/projectTypes.js'
import { REPO_ROOT } from '../fixtures.js'
import { livePromptedLanes, type LiveLane } from '../trackers.js'

// Lives in the opt-in eval tier, not `bun run test`: worktrees branch off main,
// so a prompt edited in the app would fail every parallel agent's test run
// until the re-saved file was committed and merged. Here it guards what it's
// for — the evals load the committed files, so those must match the live board.

// The board is keyed by the main checkout's path, even when run from a worktree.
const mainCheckoutPath = () => {
  const commonGitDirectory = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], {
    cwd: REPO_ROOT,
    encoding: 'utf8'
  })
  return path.dirname(commonGitDirectory.trim())
}

const projectPath = mainCheckoutPath()

const committedFileOf = (lane: LiveLane) => {
  const defaultFile = path.join(SWIMLANE_PROMPT_DIRECTORY, laneFolderName(lane.name), AGENT_PROMPT_FILE_NAME)
  const savedFile = lane.agentFilePath ? path.relative(projectPath, path.resolve(projectPath, lane.agentFilePath)) : ''
  return path.join(REPO_ROOT, savedFile || defaultFile)
}

const liveLanes = await livePromptedLanes(projectPath)

describe.skipIf(liveLanes.length === 0)('lane prompt files match the live board', () => {
  it.each(liveLanes.map((lane) => [lane.name, lane] as const))('%s', (_laneName, lane) => {
    const committedFile = committedFileOf(lane)
    const fix = "Type in the lane's ⚙ Agent prompt (it autosaves to the file), then commit the file."
    expect(existsSync(committedFile), `${committedFile} is missing. ${fix}`).toBe(true)
    const committed = readFileSync(committedFile, 'utf8').trim()
    expect(committed, `${path.basename(committedFile)} is out of sync with the app. ${fix}`).toBe(lane.agentPrompt.trim())
  })
})
