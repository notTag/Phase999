import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ReleaseRun, ReleaseStatus } from '@/shared/release'
import { useReleaseStore } from '@/stores/release'

const api = vi.hoisted(() => ({
  canRelease: vi.fn(() => true),
  releaseStatus: vi.fn<(projectPath: string) => Promise<ReleaseStatus>>(),
  onReleaseProgress: vi.fn<(callback: (run: ReleaseRun) => void) => void>()
}))
vi.mock('@/services/phase999Api', () => ({ phase999Api: api }))

const runOf = (projectPath: string, version: string) => ({ projectPath, version, status: 'running' }) as ReleaseRun

describe('release runs', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    setActivePinia(createPinia())
  })

  it('shows a run that was already going, and keeps the progress of each project apart', async () => {
    const runs: Record<string, ReleaseRun> = { '/code/a': runOf('/code/a', '1.0.0'), '/code/b': runOf('/code/b', '2.0.0') }
    api.releaseStatus.mockImplementation(async (projectPath) => ({ available: true, run: runs[projectPath] }))
    const store = useReleaseStore()

    await store.load('/code/a')
    await store.load('/code/b')
    expect([store.runOf('/code/a')?.version, store.runOf('/code/b')?.version]).toEqual(['1.0.0', '2.0.0'])
    expect(api.onReleaseProgress).toHaveBeenCalledOnce()

    const [[reportProgress]] = api.onReleaseProgress.mock.calls
    reportProgress(runOf('/code/b', '2.1.0'))
    expect([store.runOf('/code/a')?.version, store.runOf('/code/b')?.version]).toEqual(['1.0.0', '2.1.0'])
  })

  it('has no run and no release for a project that cannot release', async () => {
    api.releaseStatus.mockResolvedValue({ available: false, run: null })
    const store = useReleaseStore()
    await store.load('/code/a')
    expect([store.availableByProject['/code/a'], store.runOf('/code/a')]).toEqual([false, null])
  })

  it('asks nothing in the web app, which cannot release', async () => {
    api.canRelease.mockReturnValue(false)
    await useReleaseStore().load('/code/a')
    expect(api.releaseStatus).not.toHaveBeenCalled()
    expect(api.onReleaseProgress).not.toHaveBeenCalled()
  })
})
