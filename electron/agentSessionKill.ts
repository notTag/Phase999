import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import type { AgentSessionKill, TabLiveness } from '../src/shared/projectTypes.js'
import { remoteShell, type SshMachine } from './sshHosts.js'

const execFileAsync = promisify(execFile)

const TERM_GRACE_MS = 3000
const KILL_SETTLE_MS = 500
const PS_ARGS = ['-axo', 'pid=,args=', '-ww']
const PS_PARENT_ARGS = ['-axo', 'pid=,ppid=']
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

export const processTreePids = (psOutput: string, knownPids: number[]): number[] => {
  const processes = psOutput.split('\n').map((line) => {
    const [pid, parentPid] = line.trim().split(/\s+/).map(Number)
    return { pid, parentPid }
  })
  const treePids = new Set(knownPids)
  let previousSize: number
  do {
    previousSize = treePids.size
    for (const { pid, parentPid } of processes) if (treePids.has(parentPid)) treePids.add(pid)
  } while (treePids.size > previousSize)
  return processes.map(({ pid }) => pid).filter((pid) => treePids.has(pid))
}

export const sessionLiveness = async (host: ProcessHost, wordRunsBySession: string[][][]): Promise<TabLiveness[]> => {
  const psOutput = await host.listProcesses().catch(() => '')
  const isReadable = psOutput.trim() !== ''
  return wordRunsBySession.map((sessionWordRuns) => {
    if (!isReadable) return 'unknown'
    return sessionPids(psOutput, sessionWordRuns).length > 0 ? 'alive' : 'gone'
  })
}

const signalLeavingSurvivorsToRescan = (pid: number, signal: KillSignal) => {
  try {
    process.kill(pid, `SIG${signal}`)
  } catch {
    return
  }
}

const localPs = async (args: string[]) => (await execFileAsync('/bin/ps', args, { maxBuffer: PS_MAX_OUTPUT_BYTES })).stdout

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

export const killProcessTree = (rootPid: number): Promise<AgentSessionKill> => {
  const seenPids = new Set([rootPid])
  const runningPids = async () => {
    const treePids = processTreePids(await localPs(PS_PARENT_ARGS), [...seenPids])
    for (const pid of treePids) seenPids.add(pid)
    return treePids
  }
  return endProcesses(localProcessHost.signal, runningPids)
}
