import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

import {
  AGENT_PROMPT_FILE_NAME,
  isAppWrittenAgentCopy,
  laneFolderName,
  SWIMLANE_PROMPT_DIRECTORY,
  withAdditionalContext,
  type LaneMarkdownContext,
  type SwimLane
} from '../src/shared/projectTypes.js'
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

const agentFilePathInRepo = (liveLane: LiveLane, boardCheckout: string): string => {
  const defaultPath = path.join(SWIMLANE_PROMPT_DIRECTORY, laneFolderName(liveLane.name), AGENT_PROMPT_FILE_NAME)
  if (!liveLane.agentFilePath) return defaultPath
  const savedPath = path.resolve(boardCheckout, liveLane.agentFilePath)
  return path.relative(boardCheckout, savedPath)
}

const readAgentFile = (liveLane: LiveLane, { boardCheckout, evalCheckout }: Checkouts): LaneMarkdownContext | undefined => {
  const filePath = agentFilePathInRepo(liveLane, boardCheckout)
  const absolutePath = path.join(evalCheckout, filePath)
  if (!existsSync(absolutePath)) return undefined
  return { filePath, content: readFileSync(absolutePath, 'utf8') }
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

export const promptShownToJudge = (repoPath: string, evalLane: EvalLane): string => {
  const { lane } = evalLane
  const agentFileContext = agentFileContextIn(repoPath, evalLane)
  if (!agentFileContext || isAppWrittenAgentCopy(agentFileContext.content, lane)) return lane.agentPrompt
  return withAdditionalContext(lane.agentPrompt, agentFileContext)
}
