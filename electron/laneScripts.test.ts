import { execFile } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { constants, tmpdir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { SwimLane, Ticket } from '../src/shared/projectTypes.js'
import {
  headlessScriptOutcome,
  laneScriptRefusal,
  orchestratorScriptEnvironment,
  runHeadlessScript,
  scriptShellCommand,
  stopHeadlessScript,
  ticketScriptEnvironment
} from './laneScripts.js'
import { clearExitMarkers, markedExitCode, scriptMarkingExitCode, withExitMarkers } from './tabExitMarkers.js'

const execFileAsync = promisify(execFile)

let root: string

beforeEach(() => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), "t380 it's a folder-")))
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

const writeScript = (body: string, { name = 'run = it.sh', mode = 0o755 } = {}) => {
  const scriptPath = path.join(root, name)
  writeFileSync(scriptPath, `#!/bin/sh\n${body}\n`)
  chmodSync(scriptPath, mode)
  return scriptPath
}

const lane = (fields: Partial<SwimLane> = {}): SwimLane => ({
  id: 'dev',
  name: 'In Dev',
  agentPrompt: '',
  agentFilePath: '',
  agentRunner: 'script',
  ...fields
})
const HOSTILE_TITLE = `Fix "it's" $(touch pwned) \`touch pwned\`; touch pwned\ntouch pwned\r\n\u2028end`
const ticket = { id: 'ticket-1', number: 42, laneId: 'dev', title: HOSTILE_TITLE, moveToLaneId: 'release' } as Ticket
const board = () => ({ projectPath: root, databasePath: '/data/a b.sqlite', lane: lane() })
const PRINT_VARIABLES = 'env | sort | sed -n "/^PHASE999_/p"; pwd'

describe('#380 script checks', () => {
  const refusalOf = (agentScriptPath: string) => laneScriptRefusal(lane({ agentScriptPath }), 'agent', root)

  it('names what is wrong with the path', () => {
    writeScript('exit 0', { name: 'plain.sh', mode: 0o644 })
    mkdirSync(path.join(root, 'folder'))
    expect(refusalOf('')).toBe('In Dev: no script path set for the ticket script.')
    expect(refusalOf('~/missing.sh')).toBe('In Dev: script not found: ~/missing.sh')
    expect(refusalOf('~/folder')).toBe('In Dev: script not found: ~/folder')
    expect(refusalOf('~/plain.sh')).toBe("In Dev: script isn't executable. Run chmod +x ~/plain.sh")
  })

  it('accepts an executable under the home folder', () => {
    writeScript('exit 0', { name: 'ok.sh' })
    expect(refusalOf('~/ok.sh')).toBeUndefined()
  })

  it('refuses a section that is no longer set to Script', () => {
    const agentLane = lane({ agentRunner: undefined, agentScriptPath: '~/ok.sh' })
    expect(laneScriptRefusal(agentLane, 'agent', root)).toContain('its settings changed')
  })
})

describe('#380 the command a terminal tab runs', () => {
  const runInTab = (scriptPath: string, tabTitle: string) => {
    const environment = ticketScriptEnvironment(board(), ticket, { branchName: 't42-fix', worktreePath: root })
    const command = scriptMarkingExitCode(path.join(root, 'marks'), tabTitle, scriptShellCommand(scriptPath, environment, root))
    return execFileAsync('/bin/sh', ['-c', `${command}; echo shell-still-open`], { cwd: '/' })
  }

  it('passes a hostile title through as one harmless line', async () => {
    const { stdout } = await runInTab(writeScript(PRINT_VARIABLES), 'tab')
    expect(stdout.trim().split('\n')).toEqual([
      'PHASE999_BRANCH=t42-fix',
      'PHASE999_DATABASE_PATH=/data/a b.sqlite',
      'PHASE999_LANE_ID=dev',
      'PHASE999_LANE_NAME=In Dev',
      'PHASE999_NEXT_LANE_ID=release',
      `PHASE999_PROJECT_PATH=${root}`,
      'PHASE999_TICKET_ID=ticket-1',
      'PHASE999_TICKET_NUMBER=42',
      `PHASE999_TICKET_TITLE=Fix "it's" $(touch pwned) \`touch pwned\`; touch pwned touch pwned end`,
      `PHASE999_WORKTREE_PATH=${root}`,
      root,
      'shell-still-open'
    ])
    expect(existsSync(path.join(root, 'pwned'))).toBe(false)
  })

  it('types a line short enough for a terminal, however long the values are', () => {
    const terminalLineLimit = 1024
    const environment = ticketScriptEnvironment(board(), { ...ticket, title: 'x'.repeat(5000) }, {})
    const command = scriptMarkingExitCode(path.join(root, 'marks'), 'tab', scriptShellCommand('/run.sh', environment, root))
    expect(command.length).toBeLessThan(terminalLineLimit / 2)
  })

  it.each([0, 3])('records exit code %d and counts the tab as finished', async (exitCode) => {
    const markers = path.join(root, 'marks')
    await runInTab(writeScript(`exit ${exitCode}`), 'tab')
    expect(markedExitCode(markers, 'tab')).toBe(exitCode)
    expect(withExitMarkers(markers, ['tab'], ['alive'])).toEqual(['gone'])

    clearExitMarkers(markers, [{ title: 'tab', command: '' }])
    expect(markedExitCode(markers, 'tab')).toBeUndefined()
  })

  it('has no exit code for a tab nobody marked', () => {
    expect(markedExitCode(path.join(root, 'marks'), 'closed tab')).toBeUndefined()
  })
})

describe('#380 headless scripts', { timeout: 15_000 }, () => {
  const withinTenSeconds = { timeout: 10_000 }
  const launch = (runId: string, scriptPath: string, environment = orchestratorScriptEnvironment(board(), ['a', 'b'])) =>
    runHeadlessScript({ runId, scriptPath, environment, directory: root, homeDirectory: root })

  it('saves the output and the exit code', async () => {
    const finish = await launch('codes', writeScript('echo "$PHASE999_TICKET_IDS in $(pwd)"; echo oops >&2; exit 7'))
    expect(finish).toMatchObject({ exitCode: 7, stopped: false })
    expect(finish.output).toContain(`a,b in ${root}`)
    expect(finish.output).toContain('oops')
    expect(headlessScriptOutcome('codes')).toEqual(finish)
  })

  it('leaves ticket ids empty when started without tickets', () => {
    expect(orchestratorScriptEnvironment(board(), []).PHASE999_TICKET_IDS).toBe('')
  })

  it('stops the whole process group', async () => {
    const childPidPath = path.join(root, 'child.pid')
    const running = launch('stopped', writeScript(`sleep 60 & echo $! > '${path.basename(childPidPath)}'; wait`))
    await expect.poll(() => existsSync(childPidPath) && readFileSync(childPidPath, 'utf8').trim(), withinTenSeconds).toBeTruthy()
    expect(headlessScriptOutcome('stopped')).toBe('running')

    const childPid = Number(readFileSync(childPidPath, 'utf8'))
    expect(await stopHeadlessScript('stopped')).toEqual({ outcome: 'killed' })
    expect(await running).toMatchObject({ exitCode: 128 + constants.signals.SIGTERM, stopped: true })
    await expect.poll(() => { try { return process.kill(childPid, 0) } catch { return false } }, withinTenSeconds).toBe(false)
  })

  it('finishes when the script ends, even if something it started keeps the output open', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const running = launch('inherited', writeScript('sleep 60 & echo "child=$!"; exit 4'))
    try {
      await vi.waitUntil(() => vi.getTimerCount() > 0, withinTenSeconds)
      await vi.runAllTimersAsync()
      const { exitCode, output } = await running
      process.kill(Number(output.replace('child=', '')))
      expect(exitCode).toBe(4)
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps the end of a very long output and says the start was dropped', async () => {
    const { output } = await launch('long', writeScript('echo first; head -c 1100000 /dev/zero | tr "\\0" x; echo last'))
    expect(output).toMatch(/^\[earlier output dropped\]\nx+last$/)
    expect(output.length).toBeLessThan(1_100_000)
  })

  it('rejects and forgets a run whose folder is gone', async () => {
    const environment = orchestratorScriptEnvironment(board(), [])
    const request = { runId: 'no-folder', scriptPath: writeScript('exit 0'), environment, homeDirectory: root }
    await expect(runHeadlessScript({ ...request, directory: path.join(root, 'gone') })).rejects.toThrow('ENOENT')
    expect(headlessScriptOutcome('no-folder')).toBe('gone')
  })

  it('knows nothing about a run it never started', async () => {
    expect(headlessScriptOutcome('unknown')).toBe('gone')
    expect(await stopHeadlessScript('unknown')).toEqual({ outcome: 'not-found' })
  })
})
