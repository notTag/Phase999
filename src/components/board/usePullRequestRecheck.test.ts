import { effectScope, nextTick, ref, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PULL_REQUEST_RECHECK_MS, usePullRequestRecheck } from './usePullRequestRecheck'

describe('usePullRequestRecheck (#372)', () => {
  const GITHUB_URL = 'https://github.com/o/r'
  const projectPath = ref('/code/a')
  const githubUrl = ref<string | undefined>()
  const checkPullRequests = vi.fn<(path: string) => Promise<void>>()
  let boardScope: EffectScope

  const openBoard = () => boardScope.run(() => usePullRequestRecheck(projectPath, githubUrl, checkPullRequests))
  const checkedPaths = () => checkPullRequests.mock.calls.map(([path]) => path)
  const waitOneInterval = () => vi.advanceTimersByTimeAsync(PULL_REQUEST_RECHECK_MS)

  beforeEach(() => {
    vi.useFakeTimers()
    boardScope = effectScope()
    projectPath.value = '/code/a'
    githubUrl.value = GITHUB_URL
    checkPullRequests.mockReset().mockResolvedValue(undefined)
  })

  afterEach(() => {
    boardScope.stop()
    vi.useRealTimers()
  })

  it('checks when the board opens, then every 5 minutes', async () => {
    openBoard()
    expect(checkPullRequests).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(PULL_REQUEST_RECHECK_MS - 1)
    expect(checkPullRequests).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(checkPullRequests).toHaveBeenCalledTimes(2)
    await waitOneInterval()
    expect(checkPullRequests).toHaveBeenCalledTimes(3)
  })

  it('waits for a slow check to finish before counting down to the next', async () => {
    let finishCheck = () => {}
    checkPullRequests.mockReturnValueOnce(new Promise((resolve) => (finishCheck = resolve)))
    openBoard()

    await waitOneInterval()
    await waitOneInterval()
    expect(checkPullRequests).toHaveBeenCalledTimes(1)

    finishCheck()
    await waitOneInterval()
    expect(checkPullRequests).toHaveBeenCalledTimes(2)
  })

  it('stops when the board closes, even in the middle of a check', async () => {
    openBoard()
    await waitOneInterval()
    let finishCheck = () => {}
    checkPullRequests.mockReturnValueOnce(new Promise((resolve) => (finishCheck = resolve)))
    await waitOneInterval()
    expect(checkPullRequests).toHaveBeenCalledTimes(3)

    boardScope.stop()
    finishCheck()
    await waitOneInterval()
    expect(checkPullRequests).toHaveBeenCalledTimes(3)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('follows a project switch and drops the old board', async () => {
    openBoard()
    await vi.advanceTimersByTimeAsync(0)
    projectPath.value = '/code/b'
    await nextTick()
    await waitOneInterval()
    expect(checkedPaths()).toEqual(['/code/a', '/code/b', '/code/b'])
  })

  it('waits for the project to load its GitHub link', async () => {
    githubUrl.value = undefined
    openBoard()
    await waitOneInterval()
    expect(checkPullRequests).not.toHaveBeenCalled()

    githubUrl.value = GITHUB_URL
    await nextTick()
    expect(checkPullRequests).toHaveBeenCalledTimes(1)
  })

  it('keeps going after a failed check', async () => {
    checkPullRequests.mockRejectedValueOnce(new Error('offline'))
    openBoard()
    await waitOneInterval()
    expect(checkPullRequests).toHaveBeenCalledTimes(2)
  })
})
