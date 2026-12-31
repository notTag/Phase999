import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_OPEN_IN_TARGET_ID } from '@/shared/openInTargets'
import { useOpenInStore } from '@/stores/openIn'

const STORAGE_KEY = 'phase999-open-in'
const saved = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (key: string) => saved.get(key) ?? null,
  setItem: (key: string, value: string) => void saved.set(key, value)
})

describe('Open In choice', () => {
  beforeEach(() => {
    saved.clear()
    setActivePinia(createPinia())
  })

  it.each([
    ['nothing', undefined, DEFAULT_OPEN_IN_TARGET_ID],
    ['an app that no longer exists', 'removed-app', DEFAULT_OPEN_IN_TARGET_ID],
    ['a known app', 'zed', 'zed']
  ])('starts from %s saved', (_name, savedId, selectedId) => {
    if (savedId) saved.set(STORAGE_KEY, savedId)
    const store = useOpenInStore()
    expect([store.selectedId, store.selectedTarget.id]).toEqual([selectedId, selectedId])
  })

  it('saves a valid choice and ignores an unknown one', () => {
    const store = useOpenInStore()
    store.select('ghostty')
    store.select('removed-app')
    expect(store.selectedTarget.label).toBe('Ghostty')
    expect(saved.get(STORAGE_KEY)).toBe('ghostty')
  })
})
