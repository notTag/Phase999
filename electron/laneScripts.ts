import { spawn, type ChildProcess } from 'node:child_process'
import { accessSync, constants as fileModes, statSync } from 'node:fs'
import { constants as osConstants } from 'node:os'
import path from 'node:path'

import {
  effectiveNextLaneId,
  laneRunner,
  laneScriptPath,
  scriptPathRefusal,
  shellQuote,
  type AgentSessionKill,
  type LaneSection,
  type ScriptFinish,
  type ScriptOutcome,
  type SwimLane,
  type Ticket
} from '../src/shared/projectTypes.js'
import { agentSearchPath } from './agentRun.js'
import { endProcesses, type KillSignal } from './agentSessionKill.js'

const MAX_OUTPUT_CHARACTERS = 1024 * 1024
const DROPPED_OUTPUT_NOTE = '[earlier output dropped]\n'
const INHERITED_OUTPUT_GRACE_MS = 1000
const MAX_KEPT_FINISHES = 100
const SIGNAL_EXIT_CODE_BASE = 128

export type ScriptEnvironment = Record<string, string>

const expandedHomePath = (scriptPath: string, homeDirectory: string): string =>
  scriptPath.startsWith('~/') ? path.join(homeDirectory, scriptPath.slice(2)) : scriptPath

const isFile = (filePath: string): boolean => {
  try {
    return statSync(filePath).isFile()
  } catch {
    return false
  }
}

const isExecutable = (filePath: string): boolean => {
  try {
    accessSync(filePath, fileModes.X_OK)
    return true
  } catch {
    return false
  }
}

export const laneScriptRefusal = (lane: SwimLane, section: LaneSection, homeDirectory: string): string | undefined => {
  if (laneRunner(lane, section) !== 'script') return `${lane.name}: its settings changed. Open Auto Run again.`
  const pathRefusal = scriptPathRefusal(lane, section)
  if (pathRefusal) return pathRefusal
  const scriptPath = laneScriptPath(lane, section)
  const absolutePath = expandedHomePath(scriptPath, homeDirectory)
  if (!isFile(absolutePath)) return `${lane.name}: script not found: ${scriptPath}`
  if (!isExecutable(absolutePath)) return `${lane.name}: script isn't executable. Run chmod +x ${scriptPath}`
  return undefined
}

export const checkedLaneScript = (lane: SwimLane, section: LaneSection, homeDirectory: string): string => {
  const refusal = laneScriptRefusal(lane, section, homeDirectory)
  if (refusal) throw new Error(refusal)
  return expandedHomePath(laneScriptPath(lane, section), homeDirectory)
}

export interface ScriptBoard {
  projectPath: string
  databasePath?: string
  lane: SwimLane
}

export interface TicketScriptPlacement {
  branchName?: string
  worktreePath?: string
}

const withoutControlCharacters = (value: string): string => value.replace(/[\p{Cc}\u2028\u2029]+/gu, ' ')

const singleLineEnvironment = (environment: Record<string, string | undefined>): ScriptEnvironment => {
  const entries = Object.entries(environment).map(([name, value]) => [name, withoutControlCharacters(value ?? '')])
  return Object.fromEntries(entries)
}

const boardEnvironment = ({ projectPath, databasePath, lane }: ScriptBoard) => ({
  PHASE999_PROJECT_PATH: projectPath,
  PHASE999_DATABASE_PATH: databasePath,
  PHASE999_LANE_ID: lane.id,
  PHASE999_LANE_NAME: lane.name
})

export const ticketScriptEnvironment = (
  board: ScriptBoard,
  ticket: Ticket,
  { branchName, worktreePath }: TicketScriptPlacement
): ScriptEnvironment =>
  singleLineEnvironment({
    ...boardEnvironment(board),
    PHASE999_TICKET_ID: ticket.id,
    PHASE999_TICKET_NUMBER: String(ticket.number),
    PHASE999_TICKET_TITLE: ticket.title,
    PHASE999_BRANCH: branchName,
    PHASE999_WORKTREE_PATH: worktreePath,
    PHASE999_NEXT_LANE_ID: effectiveNextLaneId(ticket, board.lane)
  })

export const orchestratorScriptEnvironment = (board: ScriptBoard, ticketIds: string[]): ScriptEnvironment =>
  singleLineEnvironment({ ...boardEnvironment(board), PHASE999_TICKET_IDS: ticketIds.join(',') })

export const scriptShellCommand = (scriptPath: string, environment: ScriptEnvironment, directory: string): string => {
  const assignments = Object.entries(environment).map(([name, value]) => `${name}=${shellQuote(value)}`)
  const scriptWords = [...assignments, shellQuote(scriptPath)].join(' ')
  return `cd ${shellQuote(directory)} && ${scriptWords}`
}

interface HeadlessScript {
  child: ChildProcess
  finish?: ScriptFinish
  stopRequested: boolean
}

const headlessScripts = new Map<string, HeadlessScript>()

const dropOldestFinishes = () => {
  const finishedRunIds = [...headlessScripts].flatMap(([runId, { finish }]) => (finish ? [runId] : []))
  const surplusCount = Math.max(0, finishedRunIds.length - MAX_KEPT_FINISHES)
  for (const runId of finishedRunIds.slice(0, surplusCount)) headlessScripts.delete(runId)
}

const signalGroup = (child: ChildProcess, signal: NodeJS.Signals | 0): boolean => {
  if (child.pid === undefined) return false
  try {
    return process.kill(-child.pid, signal)
  } catch {
    return false
  }
}

const killRunningScripts = () => {
  for (const { child, finish } of headlessScripts.values()) {
    if (!finish) signalGroup(child, 'SIGTERM')
  }
}

let endsScriptsOnQuit = false

const endScriptsOnQuit = () => {
  if (endsScriptsOnQuit) return
  endsScriptsOnQuit = true
  process.once('exit', killRunningScripts)
}

const exitCodeOf = (code: number | null, signal: NodeJS.Signals | null): number => {
  if (code !== null) return code
  const signalNumber = signal ? osConstants.signals[signal] : 0
  return SIGNAL_EXIT_CODE_BASE + signalNumber
}

const outputCollector = (child: ChildProcess) => {
  let output = ''
  let hasDroppedOutput = false
  const collect = (chunk: string) => {
    output += chunk
    if (output.length <= MAX_OUTPUT_CHARACTERS) return
    output = output.slice(-MAX_OUTPUT_CHARACTERS)
    hasDroppedOutput = true
  }
  for (const stream of [child.stdout, child.stderr]) stream?.setEncoding('utf8').on('data', collect)
  return () => `${hasDroppedOutput ? DROPPED_OUTPUT_NOTE : ''}${output.trim()}`
}

export interface HeadlessScriptLaunch {
  runId: string
  scriptPath: string
  environment: ScriptEnvironment
  directory: string
  homeDirectory: string
}

export const runHeadlessScript = ({
  runId,
  scriptPath,
  environment,
  directory,
  homeDirectory
}: HeadlessScriptLaunch): Promise<ScriptFinish> =>
  new Promise((resolve, reject) => {
    if (headlessScripts.has(runId)) return reject(new Error('That script run has already started.'))
    endScriptsOnQuit()
    const child = spawn('/bin/sh', ['-c', 'exec "$0"', scriptPath], {
      cwd: directory,
      env: { ...process.env, PATH: agentSearchPath(homeDirectory), ...environment },
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe']
    })
    const script: HeadlessScript = { child, stopRequested: false }
    headlessScripts.set(runId, script)
    const collectedOutput = outputCollector(child)

    const finishWith = (exitCode: number) => {
      if (script.finish) return
      script.finish = { exitCode, output: collectedOutput(), stopped: script.stopRequested }
      dropOldestFinishes()
      resolve(script.finish)
    }
    child.on('error', (error) => {
      headlessScripts.delete(runId)
      reject(error)
    })
    child.on('exit', (code, signal) => {
      const exitCode = exitCodeOf(code, signal)
      child.on('close', () => finishWith(exitCode))
      setTimeout(() => finishWith(exitCode), INHERITED_OUTPUT_GRACE_MS)
    })
  })

export const stopHeadlessScript = async (runId: string): Promise<AgentSessionKill> => {
  const script = headlessScripts.get(runId)
  if (!script || script.finish) return { outcome: 'not-found' }
  const { child } = script
  script.stopRequested = true
  const runningPids = async () => (child.pid !== undefined && signalGroup(child, 0) ? [child.pid] : [])
  const signalScript = async (_pids: number[], signal: KillSignal) => void signalGroup(child, `SIG${signal}`)
  const kill = await endProcesses(signalScript, runningPids)
  if (kill.outcome === 'failed') script.stopRequested = false
  return kill
}

export const headlessScriptOutcome = (runId: string): ScriptOutcome => {
  const script = headlessScripts.get(runId)
  if (!script) return 'gone'
  return script.finish ?? 'running'
}
