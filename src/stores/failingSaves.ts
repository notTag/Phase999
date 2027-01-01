import { expect, onTestFinished, vi } from 'vitest'
import { phase999Api } from '@/services/phase999Api'
import { useProjectsStore } from '@/stores/projects'

export const LOCKED_MESSAGE = 'database is locked'

export const silenceErrorLog = () => {
  const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  onTestFinished(() => errorLog.mockRestore())
  return errorLog
}

export const failEverySave = () => {
  const saveProjectState = vi.spyOn(phase999Api, 'saveProjectState').mockRejectedValue(new Error(LOCKED_MESSAGE))
  saveProjectState.mockClear()
  const errorLog = silenceErrorLog()
  onTestFinished(() => {
    saveProjectState.mockReset()
  })

  const expectTriedThriceAndLoggedOnce = () => {
    expect(saveProjectState).toHaveBeenCalledTimes(3)
    expect(errorLog).toHaveBeenCalledTimes(1)
    expect(useProjectsStore().error).toBe(LOCKED_MESSAGE)
  }
  return { expectTriedThriceAndLoggedOnce }
}
