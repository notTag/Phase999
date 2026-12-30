import { execFileSync } from 'node:child_process'
import path from 'node:path'

import { readLaneMarkdownContext, resolveAgentMarkdownPath } from '../electron/agentMarkdown.js'
import type { LaneMarkdownContext, SwimLane } from '../src/shared/projectTypes.js'
import { REPO_ROOT, fixtureLanes } from './fixtures.js'
import { livePromptedLanes, type LiveLane } from './trackers.js'

export type PromptSource = 'live board' | 'committed file'

export interface EvalLane {
  lane: SwimLane
  promptSource: PromptSource
  repoRelativeAgentFile?: LaneMarkdownContext
}

interface Checkouts {
  boardCheckout: string
  evalCheckout: string
}

const readAgentFile = (liveLane: LiveLane, { boardCheckout, evalCheckout }: Checkouts): LaneMarkdownContext => {
  const { name: laneName, agentFilePath } = liveLane
  const boardFilePath = resolveAgentMarkdownPath({ kind: 'agent', projectPath: boardCheckout, laneName, filePath: agentFilePath })
  const filePath = path.relative(boardCheckout, boardFilePath)
  const content = readLaneMarkdownContext('agent', path.join(evalCheckout, filePath))
  return { filePath, content }
}

export const resolveEvalLanes = (committedLanes: SwimLane[], liveLanes: LiveLane[], checkouts: Checkouts): EvalLane[] =>
  committedLanes.map((lane) => {
    const liveLane = liveLanes.find((candidate) => candidate.id === lane.id)
    if (!liveLane?.agentPrompt.trim()) return { lane, promptSource: 'committed file' }
    return {
      lane: { ...lane, agentPrompt: liveLane.agentPrompt },
      promptSource: 'live board',
      repoRelativeAgentFile: readAgentFile(liveLane, checkouts)
    }
  })

export const committedEvalLanes: EvalLane[] = fixtureLanes.map((lane) => ({ lane, promptSource: 'committed file' }))

const mainCheckoutPath = (): string => {
  const commonGitDirectory = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], {
    cwd: REPO_ROOT,
    encoding: 'utf8'
  })
  return path.dirname(commonGitDirectory.trim())
}

export const loadEvalLanes = async (): Promise<EvalLane[]> => {
  const boardCheckout = mainCheckoutPath()
  const liveLanes = await livePromptedLanes(boardCheckout)
  return resolveEvalLanes(fixtureLanes, liveLanes, { boardCheckout, evalCheckout: REPO_ROOT })
}

export const evalLaneById = (evalLanes: EvalLane[], laneId: string): EvalLane => {
  const evalLane = evalLanes.find(({ lane }) => lane.id === laneId)
  if (!evalLane) throw new Error(`No fixture lane "${laneId}" in evals/fixtures/board.json.`)
  return evalLane
}

export const agentFileContextIn = (repoPath: string, { repoRelativeAgentFile }: EvalLane): LaneMarkdownContext | undefined =>
  repoRelativeAgentFile && { ...repoRelativeAgentFile, filePath: path.join(repoPath, repoRelativeAgentFile.filePath) }

const REAL_TRACKER_FOLDER = /Library\/Application\\? Support\/(Phase999|Project999|Project\\? Tracker)/

export const refuseRealTrackerPath = (prompt: string, laneName: string): void => {
  if (REAL_TRACKER_FOLDER.test(prompt)) {
    throw new Error(`The ${laneName} lane's prompt or markdown file names the real ticket database, so the eval was not run.`)
  }
}
