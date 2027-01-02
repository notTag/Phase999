import { execFile } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'

import type { Agent, AgentSessionKill, TabLiveness } from '../src/shared/projectTypes.js'
import { remoteShell, type SshMachine } from './sshHosts.js'

const execFileAsync = promisify(execFile)

const TERM_GRACE_MS = 3000
const KILL_SETTLE_MS = 500
const PS_ARGS = ['-axo', 'pid=,args=', '-ww']
const PS_PARENT_ARGS = ['-axo', 'pid=,ppid=,lstart=']
const PS_PARENT_LINE = /^\s*(\d+)\s+(\d+)\s+(.+?)\s*$/
const PS_MAX_OUTPUT_BYTES = 16 * 1024 * 1024

export type KillSignal = 'TERM' | 'KILL'

export interface ProcessHost {
  listProcesses: () => Promise<string>
  signal: (pids: number[], signal: KillSignal) => Promise<void>
}

const containsRun = (words: string[], run: string[]) =>
  words.some((_, start) => run.every((runWord, offset) => words[start + offset] === runWord))

export const sessionPids = (psOutput: string, sessionWordRuns: string[][]): number[] =>
  psOutput.split('\n').flatMap((line) => {
    const [pidText, ...words] = line.trim().split(/\s+/)
    const pid = Number(pidText)
    const namesSession = sessionWordRuns.some((run) => run.length > 0 && containsRun(words, run))
    return namesSession && Number.isInteger(pid) && pid > 0 ? [pid] : []
  })

type StartTimeByPid = ReadonlyMap<number, string | undefined>

const processesWithParents = (psOutput: string) =>
  psOutput.split('\n').flatMap((line) => {
    const match = PS_PARENT_LINE.exec(line)
    if (!match) return []
    const [, pid, parentPid, startTime] = match
    return [{ pid: Number(pid), parentPid: Number(parentPid), startTime }]
  })

export const livingProcessTree = (psOutput: string, seen: StartTimeByPid): Map<number, string> => {
  const processes = processesWithParents(psOutput)
  const seenProcesses = processes.filter(({ pid, startTime }) => seen.has(pid) && (seen.get(pid) ?? startTime) === startTime)
  const tree = new Map(seenProcesses.map(({ pid, startTime }) => [pid, startTime]))
  let previousSize: number
  do {
    previousSize = tree.size
    for (const { pid, parentPid, startTime } of processes) if (tree.has(parentPid)) tree.set(pid, startTime)
  } while (tree.size > previousSize)
  return tree
}

export const sessionLiveness = async (host: ProcessHost, wordRunsBySession: string[][][]): Promise<TabLiveness[]> => {
  const psOutput = await host.listProcesses().catch(() => '')
  const isReadable = psOutput.trim() !== ''
  return wordRunsBySession.map((sessionWordRuns) => {
    if (!isReadable) return 'unknown'
    return sessionPids(psOutput, sessionWordRuns).length > 0 ? 'alive' : 'gone'
  })
}

type NamedAgent = Pick<Agent, 'command' | 'sessionNameArgs' | 'sessionArgs' | 'resumeArgs'>

const wordsOf = (text: string) => text.trim().split(/\s+/)

const firstRunStart = (words: string[], run: string[]) =>
  words.findIndex((_, start) => run.every((runWord, offset) => words[start + offset] === runWord))

const isOptionList = (words: string[]) => words.every((word, index) => word.startsWith('-') || words[index - 1]?.startsWith('-'))

const withoutShellQuoting = (text: string) => text.replace(/['"\\]/g, '')

const fileNameOf = (word: string) => path.posix.basename(word)

const programNameOf = ({ command }: NamedAgent) => fileNameOf(wordsOf(command)[0])

type NameClaim = 'own' | 'quoted' | 'none'

const argumentsClaimOf = (argumentWords: string[], titleWords: string[], agent: NamedAgent): NameClaim => {
  const { sessionNameArgs, sessionArgs = [], resumeArgs = [] } = agent
  if (!sessionNameArgs?.length) return 'none'
  const titleFlagStart = firstRunStart(argumentWords, [...sessionNameArgs, ...titleWords])
  if (titleFlagStart === -1) return 'none'
  const wordsBeforeName = argumentWords.slice(0, titleFlagStart)
  const ticketAgentFlags = [sessionArgs[0], resumeArgs[0]]
  if (wordsBeforeName.some((word) => ticketAgentFlags.includes(word))) return 'none'
  return isOptionList(wordsBeforeName) ? 'own' : 'quoted'
}

const nameClaimOf = (processLine: string, title: string, agents: NamedAgent[]): NameClaim => {
  const [, ...processWords] = wordsOf(processLine)
  const isSsh = fileNameOf(processWords[0] ?? '') === 'ssh'
  const unquotedWords = wordsOf(withoutShellQuoting(processWords.join(' ')))
  const remoteCommandWords = unquotedWords.slice(unquotedWords.indexOf('&&') + 1)
  const commandWords = isSsh ? remoteCommandWords : processWords
  const titleWords = wordsOf(isSsh ? withoutShellQuoting(title) : title)
  const programNames = agents.map(programNameOf)
  const programIndex = commandWords.findIndex((word) => programNames.includes(fileNameOf(word)))
  if (programIndex === -1) {
    const quotesName = agents.some(
      ({ sessionNameArgs }) => sessionNameArgs?.length && containsRun(commandWords, [...sessionNameArgs, ...titleWords])
    )
    return quotesName ? 'quoted' : 'none'
  }
  const programName = fileNameOf(commandWords[programIndex])
  const argumentWords = commandWords.slice(programIndex + 1)
  const programAgents = agents.filter((agent) => programNameOf(agent) === programName)
  const claims = programAgents.map((agent) => argumentsClaimOf(argumentWords, titleWords, agent))
  return claims.find((claim) => claim === 'own') ?? claims.find((claim) => claim === 'quoted') ?? 'none'
}

const INVISIBLE_CHARACTER_PS_ESCAPES = /\p{Cf}/u

export interface OrchestratorSearch {
  title: string
  agents: NamedAgent[]
  showsName: boolean
}

export const orchestratorLiveness = (psOutput: string, { title, agents, showsName }: OrchestratorSearch): TabLiveness => {
  if (psOutput.trim() === '') return 'unknown'
  const nameClaims = new Set(psOutput.split('\n').map((line) => nameClaimOf(line, title, agents)))
  if (nameClaims.has('own')) return 'alive'
  const canTellItIsGone = showsName && !nameClaims.has('quoted') && !INVISIBLE_CHARACTER_PS_ESCAPES.test(title)
  return canTellItIsGone ? 'gone' : 'unknown'
}

const signalLeavingSurvivorsToRescan = (pid: number, signal: KillSignal) => {
  try {
    process.kill(pid, `SIG${signal}`)
  } catch {
    return
  }
}

const localPs = async (args: string[]) => {
  const env = { ...process.env, LC_ALL: 'en_US.UTF-8' }
  const { stdout } = await execFileAsync('/bin/ps', args, { env, maxBuffer: PS_MAX_OUTPUT_BYTES })
  return stdout
}

export const localProcessHost: ProcessHost = {
  listProcesses: () => localPs(PS_ARGS),
  signal: async (pids, signal) => pids.forEach((pid) => signalLeavingSurvivorsToRescan(pid, signal))
}

export const remoteProcessHost = (machine: SshMachine): ProcessHost => ({
  listProcesses: () => remoteShell(machine, `ps ${PS_ARGS.join(' ')}`),
  signal: async (pids, signal) => {
    await remoteShell(machine, `kill -${signal} ${pids.join(' ')} 2>/dev/null; true`)
  }
})

export const sleepFor = (delayMs: number) => new Promise<void>((resolve) => setTimeout(resolve, delayMs))

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error))

const stillRunningError = (pids: number[]) => {
  const noun = pids.length === 1 ? 'process' : 'processes'
  return `${noun} ${pids.join(', ')} still running`
}

export const endProcesses = async (
  sendSignal: ProcessHost['signal'],
  runningPids: () => Promise<number[]>,
  sleep: (delayMs: number) => Promise<void> = sleepFor
): Promise<AgentSessionKill> => {
  try {
    const matched = await runningPids()
    if (matched.length === 0) return { outcome: 'not-found' }
    await sendSignal(matched, 'TERM')
    await sleep(TERM_GRACE_MS)
    const ignoredTerm = await runningPids()
    if (ignoredTerm.length === 0) return { outcome: 'killed' }
    await sendSignal(ignoredTerm, 'KILL')
    await sleep(KILL_SETTLE_MS)
    const survivors = await runningPids()
    if (survivors.length === 0) return { outcome: 'killed' }
    return { outcome: 'failed', isStillRunning: true, error: stillRunningError(survivors) }
  } catch (error) {
    return { outcome: 'failed', error: errorText(error) }
  }
}

export const killAgentSession = (
  host: ProcessHost,
  sessionWordRuns: string[][],
  sleep?: (delayMs: number) => Promise<void>
): Promise<AgentSessionKill> => {
  const runningPids = async () => sessionPids(await host.listProcesses(), sessionWordRuns)
  return endProcesses(host.signal, runningPids, sleep)
}

export const trackProcessTree = (rootPid: number): (() => Promise<number[]>) => {
  let seen: StartTimeByPid = new Map([[rootPid, undefined]])
  return async () => {
    seen = livingProcessTree(await localPs(PS_PARENT_ARGS), seen)
    return [...seen.keys()]
  }
}
