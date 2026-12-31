import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ModelDetection } from '@/shared/projectTypes'
import { useModelsStore } from '@/stores/models'

const api = vi.hoisted(() => ({
  detectedModels: vi.fn<() => Promise<ModelDetection> | undefined>(),
  refreshModels: vi.fn<() => Promise<ModelDetection>>()
}))
vi.mock('@/services/phase999Api', () => ({ phase999Api: api }))

const detectionOf = (model: string): ModelDetection => ({ models: { codex: [model] }, fetchedAt: '2026-01-01T00:00:00.000Z' })

describe('detected models', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    setActivePinia(createPinia())
  })

  it('stays empty and stops loading in the web app, which cannot detect models', async () => {
    const store = useModelsStore()
    await store.loadOnce()
    expect(store.$state).toEqual({ detected: {}, fetchedAt: '', loading: false })
  })

  it('checks once however many boards open, and replaces the list on refresh', async () => {
    api.detectedModels.mockResolvedValue(detectionOf('old'))
    api.refreshModels.mockResolvedValue(detectionOf('new'))
    const store = useModelsStore()

    await Promise.all([store.loadOnce(), store.loadOnce()])
    await store.loadOnce()
    expect(api.detectedModels).toHaveBeenCalledOnce()
    expect(store.detected).toEqual({ codex: ['old'] })

    const refreshing = store.refresh()
    expect(store.loading).toBe(true)
    await refreshing
    expect([store.detected, store.loading]).toEqual([{ codex: ['new'] }, false])
  })
})
