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

type NamedAgent = Pick<Agent, 'command' | 'sessionNameArgs'>

const wordsOf = (text: string) => text.trim().split(/\s+/)

const isRunAt = (words: string[], run: string[], start: number) => run.every((runWord, offset) => words[start + offset] === runWord)

const firstRunStart = (words: string[], run: string[]) => words.findIndex((_, start) => isRunAt(words, run, start))

const withoutShellQuoting = (text: string) => text.replace(/['"\\]/g, '')

const fileNameOf = (word: string) => path.posix.basename(word)

type NameClaim = 'own' | 'quoted' | 'none'

const nameClaimOf = (processLine: string, title: string, namedAgents: NamedAgent[]): NameClaim => {
  const [, ...processWords] = wordsOf(processLine)
  const isSsh = fileNameOf(processWords[0] ?? '') === 'ssh'
  const words = isSsh ? wordsOf(withoutShellQuoting(processWords.join(' '))) : processWords
  const titleWords = wordsOf(isSsh ? withoutShellQuoting(title) : title)
  const flagUses = namedAgents.flatMap(({ command, sessionNameArgs = [] }) => {
    const flagStart = firstRunStart(words, sessionNameArgs)
    if (flagStart === -1) return []
    const agentFileName = fileNameOf(wordsOf(command)[0])
    const isNamedProcess = isSsh || words.slice(0, flagStart).some((word) => fileNameOf(word) === agentFileName)
    return [{ isNamedProcess, hasTitle: isRunAt(words, titleWords, flagStart + sessionNameArgs.length) }]
  })
  const namedProcessUses = flagUses.filter(({ isNamedProcess }) => isNamedProcess)
  if (namedProcessUses.length > 0) return namedProcessUses.some(({ hasTitle }) => hasTitle) ? 'own' : 'none'
  const quotesName = namedAgents.some(({ sessionNameArgs = [] }) => containsRun(words, [...sessionNameArgs, ...titleWords]))
  return quotesName ? 'quoted' : 'none'
}

export interface OrchestratorSearch {
  title: string
  agents: NamedAgent[]
  orchestratorAgent: NamedAgent
  isOnOtherMachine: boolean
}

export const orchestratorLiveness = (
  psOutput: string,
  { title, agents, orchestratorAgent, isOnOtherMachine }: OrchestratorSearch
): TabLiveness => {
  if (psOutput.trim() === '') return 'unknown'
  const namedAgents = agents.filter(({ sessionNameArgs }) => sessionNameArgs?.length)
  const nameClaims = new Set(psOutput.split('\n').map((line) => nameClaimOf(line, title, namedAgents)))
  if (nameClaims.has('own')) return 'alive'
  const showsItsName = Boolean(orchestratorAgent.sessionNameArgs?.length) && !isOnOtherMachine
  return nameClaims.has('quoted') || !showsItsName ? 'unknown' : 'gone'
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
