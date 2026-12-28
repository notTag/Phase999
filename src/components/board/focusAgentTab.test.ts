// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { phase999Api } from '@/services/phase999Api'
import type { TabFocusResult } from '@/shared/projectTypes'
import { useProjectsStore } from '@/stores/projects'
import { focusAgentTab } from './focusAgentTab'

describe('focusAgentTab (#378)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  const focusWith = async (result: TabFocusResult) => {
    vi.spyOn(phase999Api, 'focusTerminalTab').mockResolvedValue(result)
    const reconcile = vi.spyOn(useProjectsStore(), 'reconcileAgentRuns').mockRejectedValue(new Error('offline'))
    const notice = await focusAgentTab({ terminalId: 'ghostty', title: '7-Dev' })
    return { notice, reconcile }
  }

  it('checks the runs at once when the tab is not found, and keeps its message', async () => {
    const { notice, reconcile } = await focusWith('not-found')
    expect(notice).toBe('That tab is no longer open.')
    expect(reconcile).toHaveBeenCalledTimes(1)
  })

  it('does not check the runs when the tab is focused', async () => {
    const { notice, reconcile } = await focusWith('focused')
    expect(notice).toBeNull()
    expect(reconcile).not.toHaveBeenCalled()
  })
})
