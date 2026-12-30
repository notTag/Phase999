import { describe, expect, it, vi } from 'vitest'

import { canFailurePass, PassingFailure } from './passingFailure.js'
import { ensureRemoteRepository, freshMainRef, repositoryRootOf, type MachineRunner } from './ticketWorktree.js'

vi.mock('node:timers/promises', () => ({ setTimeout: async () => undefined }))

const commandFailure = (stderr: string, details = {}) =>
  Object.assign(new Error('Command failed: git fetch'), { code: 128, killed: false, signal: null, stderr, ...details })

const timedOut = commandFailure('', { killed: true, signal: 'SIGTERM', code: null })

const runnerFailingOn = (command: string, error: Error): MachineRunner => ({
  machineKey: command,
  run: async (args) => {
    if (args[2] === command) throw error
    return args[2] === 'remote' ? 'origin\n' : 'origin/main\n'
  },
  pathExists: () => false,
  readText: () => '',
  appendText: () => {}
})

describe('canFailurePass (#389)', () => {
  it.each([
    "fatal: unable to access 'https://github.com/a/b/': Could not resolve host: github.com",
    'ssh: Could not resolve hostname box: nodename nor servname provided, or not known',
    "fatal: unable to access 'https://github.com/a/b/': Failed to connect to github.com port 443 after 75003 ms: Couldn't connect to server",
    'ssh: connect to host github.com port 22: Operation timed out\nfatal: Could not read from remote repository.',
    'ssh: connect to host 127.0.0.1 port 1: Connection refused',
    'kex_exchange_identification: read: Connection reset by peer',
    'Connection closed by 140.82.112.3 port 22',
    'ssh: connect to host box port 22: Network is unreachable',
    'ssh: connect to host box port 22: No route to host',
    'fatal: the remote end hung up unexpectedly',
    "fatal: unable to access 'https://github.com/a/b/': The requested URL returned error: 503"
  ])('passes with time: %s', (stderr) => {
    expect(canFailurePass(commandFailure(stderr))).toBe(true)
  })

  it.each([
    'git@github.com: Permission denied (publickey).\nfatal: Could not read from remote repository.',
    'user@box: Permission denied (publickey).\nConnection closed by 10.0.0.1 port 22',
    'Host key verification failed.\nfatal: Could not read from remote repository.',
    "remote: Repository not found.\nfatal: repository 'https://github.com/a/b/' not found",
    "fatal: Authentication failed for 'https://github.com/a/b/'",
    "fatal: unable to access 'https://github.com/a/b/': The requested URL returned error: 403",
    'fatal: not a git repository (or any of the parent directories): .git',
    "fatal: 'origin' does not appear to be a git repository",
    'something nobody has seen before',
    ''
  ])('does not pass with time: %s', (stderr) => {
    expect(canFailurePass(commandFailure(stderr))).toBe(false)
  })

  it('reads the cause behind a rewritten message', () => {
    expect(canFailurePass(new Error('Cannot reach box', { cause: timedOut }))).toBe(true)
    expect(canFailurePass(new Error('Cannot reach box'))).toBe(false)
    expect(canFailurePass('Connection refused')).toBe(false)
  })

  it('knows a fetch that timed out, and one that ran out of ref-lock retries', async () => {
    const lockRace = commandFailure("error: cannot lock ref 'refs/remotes/origin/a': is at 1 but expected 2")
    const failureOf = (error: Error, repository: string) =>
      freshMainRef(repository, runnerFailingOn('fetch', error)).catch((failure: unknown) => failure)

    expect(canFailurePass(await failureOf(timedOut, '/timed-out'))).toBe(true)
    const lockFailure = await failureOf(lockRace, '/locked')
    expect(lockFailure).toBeInstanceOf(PassingFailure)
    expect(canFailurePass(lockFailure)).toBe(true)
  })

  it('tells a dropped connection from a folder that is not a repository', async () => {
    const failureOf = (error: Error) => repositoryRootOf('/x', runnerFailingOn('rev-parse', error)).catch((failure: unknown) => failure)
    expect(canFailurePass(await failureOf(timedOut))).toBe(true)
    expect(canFailurePass(await failureOf(commandFailure('fatal: not a git repository')))).toBe(false)
  })

  it('does not repeat a clone that may still be running on the machine', async () => {
    const cloneFailure = (error: Error) => {
      const runner = { ...runnerFailingOn('clone', error), run: async () => Promise.reject(error) }
      return ensureRemoteRepository('/repo', runner, async () => 'https://github.com/a/b').catch((failure: unknown) => failure)
    }
    expect(canFailurePass(await cloneFailure(timedOut))).toBe(false)
    expect(canFailurePass(await cloneFailure(commandFailure('Connection closed by remote host', { code: 255 })))).toBe(false)
    expect(canFailurePass(await cloneFailure(commandFailure('fatal: Could not resolve host: github.com')))).toBe(true)
  })
})
