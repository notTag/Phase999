import { EventEmitter } from 'node:events'

import type { AppUpdater } from 'electron-updater'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { startUpdateCheck } from './autoUpdate.js'

// A real EventEmitter, because the property under test is an EventEmitter one:
// emitting 'error' with no listener attached rethrows the error.
const updaterWithCheckResult = (checkResult: Promise<unknown>) => {
  const updater = new EventEmitter()
  Object.assign(updater, { checkForUpdatesAndNotify: () => checkResult })
  return updater as EventEmitter & AppUpdater
}

describe('startUpdateCheck', () => {
  const warn = vi.spyOn(console, 'warn')
  beforeEach(() => void warn.mockReset().mockImplementation(() => undefined))

  it('logs a rejected check without blocking the launch', async () => {
    const updater = updaterWithCheckResult(Promise.reject(new Error('getaddrinfo ENOTFOUND')))
    await expect(startUpdateCheck(updater)).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('getaddrinfo ENOTFOUND'))
  })

  it('logs an error event instead of rethrowing it', async () => {
    const updater = updaterWithCheckResult(Promise.resolve(null))
    await startUpdateCheck(updater)
    expect(() => updater.emit('error', new Error('code signature invalid'))).not.toThrow()
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('code signature invalid'))
  })
})
