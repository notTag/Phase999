import { execFile, spawn } from 'node:child_process'
import { once } from 'node:events'
import { promisify } from 'node:util'

import { describe, expect, it, vi } from 'vitest'

import { shellQuote } from '../src/shared/projectTypes.js'
import {
  killAgentSession,
  livingProcessTree,
  localProcessHost,
  orchestratorLiveness,
  sessionLiveness,
  sessionPids,
  type KillSignal,
  type OrchestratorSearch,
  type ProcessHost
} from './agentSessionKill.js'
import { sshTabCommand, type SshMachine } from './sshHosts.js'

const SESSION = '3b241101-e2bb-4255-8caf-4136c566a962'
const OTHER_SESSION = '9f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f'
const CLAUDE_RUNS = [
  ['--session-id', SESSION],
  ['--resume', SESSION]
]

describe('sessionPids', () => {
  it('finds the processes started or resumed under the session id', () => {
    const psOutput = [
      `  101 claude --name 281-Dev --session-id ${SESSION} do it`,
      `  102 claude --resume ${SESSION} Continue the task.`,
      `  103 claude --session-id ${OTHER_SESSION} other ticket`,
      '  104 claude --bg --name AUTORUN-ORCHESTRATOR-IN-DEVELOPMENT'
    ].join('\n')
    expect(sessionPids(psOutput, CLAUDE_RUNS)).toEqual([101, 102])
  })

  it('ignores a session id that only prefixes or is prefixed by another token', () => {
    const psOutput = [
      `  201 claude --session-id ${SESSION}0`,
      `  202 claude --session-id x${SESSION}`,
      `  203 claude --session-id ${SESSION.slice(0, -1)}`
    ].join('\n')
    expect(sessionPids(psOutput, CLAUDE_RUNS)).toEqual([])
  })

  it('ignores the id when it is not the value of a session flag', () => {
    const psOutput = `  301 claude --name t1 Message the agent whose session is ${SESSION}`
    expect(sessionPids(psOutput, CLAUDE_RUNS)).toEqual([])
  })

  it("matches a custom agent's own session flags, joined or split", () => {
    const psOutput = [`  401 codex --session ${SESSION}`, `  402 aider --chat=${SESSION}`, `  403 claude --session ${SESSION}`].join('\n')
    const customRuns = [['--session', SESSION], [`--chat=${SESSION}`]]
    expect(sessionPids(psOutput, customRuns)).toEqual([401, 402, 403])
    expect(sessionPids(psOutput, CLAUDE_RUNS)).toEqual([])
  })

  it('never matches on an empty run from an agent without session flags', () => {
    expect(sessionPids(`  501 claude --session-id ${SESSION}`, [[]])).toEqual([])
  })
})

describe('livingProcessTree', () => {
  const EARLY = 'Thu Dec 31 20:20:56 2026'
  const LATE = 'Thu Dec 31 20:25:00 2026'
  const line = (pid: number, parentPid: number, startTime = EARLY) => `  ${pid}     ${parentPid} ${startTime}    `
  const pidsOf = (lines: string[], seen: [number, string | undefined][]) => [...livingProcessTree(lines.join('\n'), new Map(seen)).keys()]

  it('finds children and grandchildren in any order, and nothing unrelated', () => {
    const lines = [line(1, 0), line(103, 102), line(101, 1), line(102, 101), line(201, 1), line(202, 201), '']
    expect(pidsOf(lines, [[101, undefined]])).toEqual([101, 102, 103])
  })

  it('still finds a process seen earlier once its parent is gone', () => {
    const afterParentExit = [line(103, 1), line(201, 1)]
    expect(pidsOf(afterParentExit, [[101, EARLY], [102, EARLY], [103, EARLY]])).toEqual([103])
  })

  it('leaves out a later process that reuses the id of one seen earlier, and its children', () => {
    const afterReuse = [line(101, 1, LATE), line(301, 101, LATE)]
    expect(pidsOf(afterReuse, [[101, EARLY]])).toEqual([])
  })
})

const fakeHost = (listings: string[]) => {
  const signals: { pids: number[]; signal: KillSignal }[] = []
  let listingIndex = 0
  const host: ProcessHost = {
    listProcesses: async () => listings[Math.min(listingIndex++, listings.length - 1)],
    signal: async (pids, signal) => void signals.push({ pids, signal })
  }
  return { host, signals }
}

const agentLine = (pid: number) => `  ${pid} claude --session-id ${SESSION} do it`
const noWait = async () => undefined

describe('killAgentSession', () => {
  it('reports not-found when nothing runs under the session', async () => {
    const { host, signals } = fakeHost([''])
    expect(await killAgentSession(host, CLAUDE_RUNS, noWait)).toEqual({ outcome: 'not-found' })
    expect(signals).toEqual([])
  })

  it('reports killed once SIGTERM ends the agent', async () => {
    const { host, signals } = fakeHost([agentLine(11), ''])
    expect(await killAgentSession(host, CLAUDE_RUNS, noWait)).toEqual({ outcome: 'killed' })
    expect(signals).toEqual([{ pids: [11], signal: 'TERM' }])
  })

  it('escalates to SIGKILL for an agent that ignores SIGTERM', async () => {
    const { host, signals } = fakeHost([agentLine(12), agentLine(12), ''])
    expect(await killAgentSession(host, CLAUDE_RUNS, noWait)).toEqual({ outcome: 'killed' })
    expect(signals).toEqual([
      { pids: [12], signal: 'TERM' },
      { pids: [12], signal: 'KILL' }
    ])
  })

  it('reports failed while the agent is still running', async () => {
    const { host } = fakeHost([agentLine(13)])
    expect(await killAgentSession(host, CLAUDE_RUNS, noWait)).toEqual({
      outcome: 'failed',
      isStillRunning: true,
      error: 'process 13 still running'
    })
  })

  it('reports failed when the host cannot be reached', async () => {
    const host: ProcessHost = {
      listProcesses: async () => {
        throw new Error('ssh: connect to host box: Connection refused')
      },
      signal: async () => undefined
    }
    expect(await killAgentSession(host, CLAUDE_RUNS, noWait)).toEqual({
      outcome: 'failed',
      error: 'ssh: connect to host box: Connection refused'
    })
  })
})

describe('sessionLiveness (#378)', () => {
  const otherRuns = [['--session-id', OTHER_SESSION]]

  it('answers every session from one process listing', async () => {
    const { host } = fakeHost([agentLine(101)])
    const listProcesses = vi.spyOn(host, 'listProcesses')
    expect(await sessionLiveness(host, [CLAUDE_RUNS, otherRuns])).toEqual(['alive', 'gone'])
    expect(listProcesses).toHaveBeenCalledTimes(1)
  })

  it('answers unknown when the process list fails or comes back empty', async () => {
    const failing = { ...fakeHost(['']).host, listProcesses: async () => Promise.reject(new Error('ps failed')) }
    expect(await sessionLiveness(failing, [CLAUDE_RUNS])).toEqual(['unknown'])
    expect(await sessionLiveness(fakeHost(['\n']).host, [CLAUDE_RUNS])).toEqual(['unknown'])
  })
})

describe('orchestratorLiveness (#457)', () => {
  const TITLE = 'AUTORUN-ORCHESTRATOR-IN-DEVELOPMENT · my app#00f76c'
  const CLAUDE = { command: 'claude', sessionNameArgs: ['--name'], sessionArgs: ['--session-id', '{sessionId}'], resumeArgs: ['--resume', '{sessionId}'] }
  const CODEX = { command: 'codex' }
  const box: SshMachine = { label: 'box', sshArgs: ['box'] }

  const livenessOf = (processes: string[], search: Partial<OrchestratorSearch> = {}) => {
    const psOutput = processes.map((process, index) => `  ${index + 1} ${process}`).join('\n')
    return orchestratorLiveness(psOutput, {
      title: TITLE,
      agents: [CLAUDE, CODEX],
      showsName: true,
      ...search
    })
  }

  it.each([
    ['its own command', `claude --model opus --name ${TITLE} You are the orchestrator`],
    ['a full path', `/opt/my tools/claude --name ${TITLE}`],
    ['an interpreter', `node /opt/bin/claude --name ${TITLE} go`],
    ['a wrapper that adds its own name first', `claude --name app --model haiku --name ${TITLE} go`]
  ])('finds the orchestrator started by %s', (_name, process) => {
    expect(livenessOf(['zsh', process])).toBe('alive')
  })

  it.each([
    ['nothing of the lane', 'zsh'],
    ["another board's orchestrator", `claude --name ${TITLE.replace('#00f76c', '#123abc')} go`],
    ['a title that only starts the same', `claude --name ${TITLE}9 go`],
    ['a ticket agent told its orchestrator', `claude --name 7-Dev Your orchestrator is ${TITLE}.`],
    ['a ticket agent quoting the command', `claude --name 7-Dev --session-id ${SESSION} Run claude --name ${TITLE} now`],
    ['a resumed ticket agent quoting the command', `claude --resume ${SESSION} Run claude --name ${TITLE} now`],
    ['a wrapped ticket agent quoting the command', `claude --name app --name 7-Dev --session-id ${SESSION} Run claude --name ${TITLE} now`],
    ['an agent without session names quoting the command', `node /opt/bin/codex -m gpt Run claude --name ${TITLE} now`],
    ['the shell that launches it', `zsh -c claude --name '${TITLE}' go`]
  ])('reads %s as none open', (_name, process) => {
    expect(livenessOf([process])).toBe('gone')
  })

  it('cannot tell when another program carries the name', () => {
    expect(livenessOf([`pgrep -f -- --name ${TITLE}`])).toBe('unknown')
    expect(livenessOf([`pgrep -f -- --name ${TITLE}`, `claude --name ${TITLE}`])).toBe('alive')
  })

  it('cannot tell when a wrapper adds a name with spaces first', () => {
    expect(livenessOf([`claude --name my app --model haiku --name ${TITLE} go`])).toBe('unknown')
  })

  it('finds an orchestrator of the agent the lane used before', () => {
    expect(livenessOf([`claude --name ${TITLE}`], { showsName: false })).toBe('alive')
  })

  it('cannot tell from a missing process when the orchestrator does not show its name here', () => {
    expect(livenessOf(['zsh'], { showsName: false })).toBe('unknown')
  })

  it('cannot tell when ps escapes a character of the title', () => {
    expect(livenessOf(['zsh'], { title: '👩‍💻-REVIEW · app#00f76c' })).toBe('unknown')
  })

  it('ignores the ssh tab of an agent without session names that quotes the command', () => {
    const sshTab = sshTabCommand(box, '/srv/claude', `codex ${shellQuote(`Run claude --name ${TITLE} now`)}`)
    expect(livenessOf([sshTab], { showsName: false })).toBe('unknown')
  })

  it('cannot tell from an empty process list', () => {
    expect(orchestratorLiveness('\n', { title: TITLE, agents: [CLAUDE], showsName: true })).toBe('unknown')
  })

  it.each([TITLE, "AUTORUN-ORCHESTRATOR-DON'T-SHIP · app#00f76c"])('finds the ssh tab of %s on another machine', async (title) => {
    const agentCommand = `claude --name ${shellQuote(title)} ${shellQuote("Don't stop")}`
    const sshTab = sshTabCommand(box, '/srv/my repo', agentCommand)
    const { stdout: sshProcess } = await promisify(execFile)('/bin/sh', ['-c', `ssh() { echo ssh "$@"; }; ${sshTab}`])
    expect(livenessOf([sshProcess.trim()], { title, showsName: false })).toBe('alive')
  })

  it('ignores the ssh tab of a ticket agent told its orchestrator', () => {
    const sshTab = sshTabCommand(box, '/srv/repo', `claude --name '7-Dev' --session-id ${SESSION} ${shellQuote(`claude --name ${TITLE}`)}`)
    expect(livenessOf([sshTab], { showsName: false })).toBe('unknown')
  })

  it.runIf(process.platform === 'darwin').each(['C', 'en_US.UTF-8'])('reads the title from ps when the app runs with LC_ALL=%s', async (locale) => {
    vi.stubEnv('LC_ALL', locale)
    const title = `AUTORUN-ORCHESTRATOR-ÜBERPRÜFUNG-審査 · test 457#${process.pid}`
    const idleScript = 'setInterval(() => undefined, 1000)'
    const agentProcess = spawn(process.execPath, ['-e', idleScript, '--', 'claude', '--name', title])
    try {
      await once(agentProcess, 'spawn')
      await vi.waitFor(async () => expect(livenessFrom(await localProcessHost.listProcesses(), title)).toBe('alive'))
      expect(livenessFrom(await localProcessHost.listProcesses(), `${title}0`)).toBe('gone')
    } finally {
      agentProcess.kill('SIGKILL')
      vi.unstubAllEnvs()
    }
  })

  const livenessFrom = (psOutput: string, title: string) =>
    orchestratorLiveness(psOutput, { title, agents: [CLAUDE], showsName: true })
})
