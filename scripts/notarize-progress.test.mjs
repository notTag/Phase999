import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import reportAppNotarization, { withNotarizeProgress } from './notarize-progress.mjs'

describe('notarization progress', () => {
  let logSpy

  beforeEach(() => {
    vi.useFakeTimers()
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('reports elapsed time until Apple answers, then stops', async () => {
    const notarization = withNotarizeProgress('DMG', () => new Promise((resolve) => setTimeout(resolve, 95_000, 'done')))
    await vi.advanceTimersByTimeAsync(95_000)

    await expect(notarization).resolves.toBe('done')
    const messages = logSpy.mock.calls.flat()
    expect(messages).toHaveLength(5)
    expect(messages[3]).toContain('still waiting on Apple notarization: DMG (1m 30s)')
    expect(messages[4]).toContain('finished: DMG (1m 35s)')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('passes a failure through and stops reporting', async () => {
    const notarization = withNotarizeProgress('DMG', () => Promise.reject(new Error('rejected by Apple')))

    await expect(notarization).rejects.toThrow('rejected by Apple')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('wraps the app notarization electron-builder runs', async () => {
    const notarizeIfProvided = vi.fn().mockResolvedValue(undefined)
    const helper = { notarizeIfProvided }
    reportAppNotarization({ packager: { helper, platformSpecificBuildOptions: {} } })

    await helper.notarizeIfProvided('/dist/Phase999.app')
    expect(notarizeIfProvided).toHaveBeenCalledWith('/dist/Phase999.app')
    const messages = logSpy.mock.calls.flat()
    expect(messages).toHaveLength(2)
    expect(messages[0]).toContain('waiting on Apple notarization: app')
    expect(messages[1]).toContain('finished: app')
  })

  it('leaves builds without notarization alone', () => {
    const notarizeIfProvided = vi.fn()
    const helper = { notarizeIfProvided }
    reportAppNotarization({ packager: { helper, platformSpecificBuildOptions: { notarize: false } } })

    expect(helper.notarizeIfProvided).toBe(notarizeIfProvided)
  })
})
