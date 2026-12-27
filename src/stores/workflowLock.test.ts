import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it, vi } from 'vitest'

import type { Project999State, SwimLane } from '@/shared/projectTypes'
import { useProjectsStore } from '@/stores/projects'
import { api } from '@/stores/projectsApiMock'
import { mockEntityWrites, PROJECT_PATH, stateWithTicketIn } from '@/stores/projectsStoreHarness'

vi.mock('@/services/project999Api', async () => ({
  project999Api: (await import('@/stores/projectsApiMock')).api
}))

beforeEach(() => {
  setActivePinia(createPinia())
  vi.clearAllMocks()
})

it('stores the default lanes of a never-saved board before locking it', async () => {
  const calls: string[] = []
  const store = useProjectsStore()
  const unsavedState: Project999State = { ...stateWithTicketIn('idea'), boards: {} }
  store.state = unsavedState
  const shownLaneIds = store.board(PROJECT_PATH).lanes.map((lane) => lane.id)
  mockEntityWrites()
  api.createLane.mockImplementation(async (_path: string, lane: SwimLane) => {
    calls.push(lane.id)
    return lane
  })
  api.setWorkflowLocked.mockImplementation(async () => {
    calls.push('lock')
    return store.state
  })

  await store.setWorkflowLocked(PROJECT_PATH, 'default', true)

  expect(calls).toEqual([...shownLaneIds, 'lock'])
  expect(api.setWorkflowLocked).toHaveBeenCalledWith(PROJECT_PATH, 'default', true)
})
