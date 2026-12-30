import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ReleaseCommand } from './release.js'
import { createLineSplitter, isReleaseCommandRunning, runInLoginShell, stopReleaseCommands } from './releaseHost.js'

const command = (text: string) => text as ReleaseCommand

describe('createLineSplitter', () => {
  it('joins chunks, splits carriage returns and strips colours', () => {
    const lines: string[] = []
    const splitter = createLineSplitter((line) => lines.push(line))
    splitter.push('one\ntw')
    splitter.push('o\r\n\u001b[32mthree\u001b[0m\rfour')
    splitter.flush()
    expect(lines).toEqual(['one', 'two', 'three', 'four'])
  })
})

describe('runInLoginShell', { timeout: 20_000 }, () => {
  let directory: string
  beforeEach(() => (directory = mkdtempSync(path.join(tmpdir(), 'release-host-'))))
  afterEach(() => {
    vi.unstubAllEnvs()
    rmSync(directory, { recursive: true, force: true })
  })

  it('passes the token as GH_TOKEN, without the variables meant for the app itself', async () => {
    const lines: string[] = []
    vi.stubEnv('ELECTRON_RUN_AS_NODE', '1')
    await runInLoginShell(directory, command('echo "token=$GH_TOKEN node=$ELECTRON_RUN_AS_NODE."'), 'abc', (line) => lines.push(line))
    expect(lines).toContain('token=abc node=.')
  })

  it('rejects with the exit code and last line', async () => {
    const run = runInLoginShell(directory, command('echo broken; exit 3'), 'abc', () => undefined)
    await expect(run).rejects.toThrow('Exit code 3: broken')
  })

  it('ignores the logout notice of the shell', async () => {
    const run = runInLoginShell(directory, command('echo broken; echo logout >&2; exit 3'), 'abc', () => undefined)
    await expect(run).rejects.toThrow('Exit code 3: broken')
  })

  it('stops the command and what it started', async () => {
    let childPid = 0
    const run = runInLoginShell(directory, command('sh -c \'echo "pid=$$"; sleep 60; true\''), 'abc', (line) => {
      childPid = Number(/^pid=(\d+)$/.exec(line)?.[1] ?? childPid)
      if (childPid) void stopReleaseCommands()
    })
    await expect(run).rejects.toThrow()
    expect(() => process.kill(childPid, 0)).toThrow()
    expect(isReleaseCommandRunning()).toBe(false)
  })
})
