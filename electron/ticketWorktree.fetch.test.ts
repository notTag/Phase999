import { beforeEach, describe, expect, it, vi } from 'vitest'

import { freshMainRef, type MachineRunner } from './ticketWorktree.js'

const { sleep } = vi.hoisted(() => ({ sleep: vi.fn(async (_delayMs: number) => undefined) }))
vi.mock('node:timers/promises', () => ({ setTimeout: sleep }))

beforeEach(() => sleep.mockClear())

const retryDelays = () => sleep.mock.calls.map(([delayMs]) => delayMs)

const LOCK_RACE_STDERR =
  "error: cannot lock ref 'refs/remotes/origin/t276': is at 07aab1de but expected f7cf74ce"

const gitFailure = (stderr: string) => Object.assign(new Error('git failed'), { stderr })

const TIMEOUT_MESSAGE =
  'Could not fetch origin — git got no answer within 60 seconds. Check your connection and try again.'

const failWith = (error: Error) => async () => {
  throw error
}

const timedOutFetch = (stderr = '') =>
  failWith(
    Object.assign(new Error('Command failed: git -C /repo fetch --quiet --prune origin'), {
      killed: true,
      signal: 'SIGTERM',
      code: null,
      stderr
    })
  )

const refLockRace = failWith(gitFailure(LOCK_RACE_STDERR))

const isFetch = (args: string[]) => args[2] === 'fetch'

type FetchBehavior = () => Promise<void>

const fakeRunner = (fetchBehaviors: FetchBehavior[], machineKey?: string) => {
  let fetchCount = 0
  const runner: MachineRunner = {
    machineKey,
    run: async (args) => {
      if (args[2] === 'remote') return 'origin\n'
      if (args[2] === 'symbolic-ref') return 'origin/main\n'
      if (!isFetch(args)) return ''
      const behavior = fetchBehaviors[fetchCount] ?? (async () => {})
      fetchCount++
      await behavior()
      return ''
    },
    pathExists: () => false,
    readText: () => '',
    appendText: () => {}
  }
  return { runner, fetchCount: () => fetchCount }
}

const deferred = () => {
  let resolve = () => {}
  const promise = new Promise<void>((settle) => {
    resolve = settle
  })
  return { promise, resolve }
}

const flushMicrotasks = () => new Promise((settle) => setImmediate(settle))

describe('freshMainRef fetch', () => {
  it('queues a second fetch of the same repository until the first settles', async () => {
    const firstFetch = deferred()
    const { runner, fetchCount } = fakeRunner([() => firstFetch.promise])

    const firstRun = freshMainRef('/repo-serial', runner)
    const secondRun = freshMainRef('/repo-serial', runner)
    await flushMicrotasks()
    expect(fetchCount()).toBe(1)

    firstFetch.resolve()
    await expect(Promise.all([firstRun, secondRun])).resolves.toEqual(['origin/main', 'origin/main'])
    expect(fetchCount()).toBe(2)
  })

  it('runs fetches of different machines side by side', async () => {
    const localFetch = deferred()
    const local = fakeRunner([() => localFetch.promise])
    const remote = fakeRunner([], 'build@host')

    const localRun = freshMainRef('/repo-parallel', local.runner)
    await expect(freshMainRef('/repo-parallel', remote.runner)).resolves.toBe('origin/main')

    localFetch.resolve()
    await localRun
  })

  it('retries a fetch that lost a ref-lock race', async () => {
    const { runner, fetchCount } = fakeRunner([
      async () => {
        throw gitFailure(LOCK_RACE_STDERR)
      }
    ])
    await expect(freshMainRef('/repo-retry', runner)).resolves.toBe('origin/main')
    expect(fetchCount()).toBe(2)
    expect(retryDelays()).toEqual([250])
  })

  it('retries a prune that found packed-refs locked', async () => {
    const { runner, fetchCount } = fakeRunner([
      async () => {
        throw gitFailure("error: Unable to create '/repo/.git/packed-refs.lock': File exists.")
      }
    ])
    await expect(freshMainRef('/repo-packed-refs', runner)).resolves.toBe('origin/main')
    expect(fetchCount()).toBe(2)
  })

  it('gives up after three ref-lock failures', async () => {
    const lockRace = async () => {
      throw gitFailure(LOCK_RACE_STDERR)
    }
    const { runner, fetchCount } = fakeRunner([lockRace, lockRace, lockRace, lockRace])
    await expect(freshMainRef('/repo-exhausted', runner)).rejects.toThrow(`Could not fetch origin — ${LOCK_RACE_STDERR}`)
    expect(fetchCount()).toBe(3)
    expect(retryDelays()).toEqual([250, 750])
  })

  it('fails at once on any other fetch error', async () => {
    const { runner, fetchCount } = fakeRunner([
      async () => {
        throw gitFailure('fatal: could not read from remote repository')
      }
    ])
    await expect(freshMainRef('/repo-offline', runner)).rejects.toThrow(
      'Could not fetch origin — fatal: could not read from remote repository'
    )
    expect(fetchCount()).toBe(1)
  })

  it.each([undefined, 'build@host'])('#383 retries a fetch that timed out once (machine: %s)', async (machineKey) => {
    const { runner, fetchCount } = fakeRunner([timedOutFetch()], machineKey)
    await expect(freshMainRef('/repo-timeout-once', runner)).resolves.toBe('origin/main')
    expect(fetchCount()).toBe(2)
  })

  it.each(['', 'warning: added github.com to the list of known hosts'])(
    '#383 names the timeout after two timed-out fetches (stderr: "%s")',
    async (stderr) => {
      const { runner, fetchCount } = fakeRunner([timedOutFetch(stderr), timedOutFetch(stderr)])
      await expect(freshMainRef('/repo-timeout-twice', runner)).rejects.toThrow(new Error(TIMEOUT_MESSAGE))
      expect(fetchCount()).toBe(2)
    }
  )

  it('#383 keeps both ref-lock retries after a timeout', async () => {
    const { runner, fetchCount } = fakeRunner([timedOutFetch(), refLockRace, refLockRace])
    await expect(freshMainRef('/repo-timeout-then-race', runner)).resolves.toBe('origin/main')
    expect(fetchCount()).toBe(4)
    expect(retryDelays()).toEqual([250, 750])
  })

  it('#383 allows one timeout retry even with ref-lock races in between', async () => {
    const { runner, fetchCount } = fakeRunner([timedOutFetch(), refLockRace, timedOutFetch()])
    await expect(freshMainRef('/repo-timeout-race-timeout', runner)).rejects.toThrow(new Error(TIMEOUT_MESSAGE))
    expect(fetchCount()).toBe(3)
  })

  it('#383 runs the next queued fetch only after both timeouts', async () => {
    const retryStarted = deferred()
    const retryTimesOut = deferred()
    const hangingRetry = async () => {
      retryStarted.resolve()
      await retryTimesOut.promise
      await timedOutFetch()()
    }
    const { runner, fetchCount } = fakeRunner([timedOutFetch(), hangingRetry])
    const firstRun = freshMainRef('/repo-timeout-queue', runner)
    const firstFailure = expect(firstRun).rejects.toThrow(new Error(TIMEOUT_MESSAGE))
    const secondRun = freshMainRef('/repo-timeout-queue', runner)

    await retryStarted.promise
    await flushMicrotasks()
    expect(fetchCount()).toBe(2)

    retryTimesOut.resolve()
    await firstFailure
    await expect(secondRun).resolves.toBe('origin/main')
    expect(fetchCount()).toBe(3)
  })
})
