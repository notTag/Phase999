import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Phase999State, WorkflowSummary } from '@/shared/projectTypes'
import { useProjectsStore } from '@/stores/projects'
import { api } from '@/stores/projectsApiMock'
import { mockEntityWrites, PROJECT_PATH, stateWithTicketIn } from '@/stores/projectsStoreHarness'

vi.mock('@/services/phase999Api', async () => ({
  phase999Api: (await import('@/stores/projectsApiMock')).api
}))

const workflow = (id: string, name: string): WorkflowSummary => ({ id, name, lanes: [] })

const boardWith = (workflows: WorkflowSummary[]): Phase999State => {
  const state = stateWithTicketIn('idea')
  const board = state.boards![PROJECT_PATH]
  return { ...state, boards: { [PROJECT_PATH]: { ...board, workflows, activeWorkflowId: 'default' } } }
}

describe('adding a workflow', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    api.saveProjectState.mockImplementation(async (state: Phase999State) => state)
    mockEntityWrites()
  })

  const seededStore = () => {
    const store = useProjectsStore()
    const active = workflow('default', 'Dev Flow')
    store.state = boardWith([active])
    const added = boardWith([active, workflow('hotfix', 'Hotfix')])
    api.createEmptyWorkflow.mockResolvedValue(added)
    api.cloneWorkflow.mockResolvedValue(added)
    store.agentRunning = { 'ticket-1': true }
    return store
  }

  it.each([
    ['createEmptyWorkflow', 'Created'],
    ['cloneWorkflow', 'Cloned']
  ] as const)('%s adds it while agents run and says the board stays put', async (action, verb) => {
    const store = seededStore()

    await store[action](PROJECT_PATH, 'Hotfix')

    expect(api[action]).toHaveBeenCalledWith(PROJECT_PATH, 'Hotfix')
    expect(store.state.boards?.[PROJECT_PATH].activeWorkflowId).toBe('default')
    expect(store.notice).toBe(`${verb} “Hotfix”. Board stays on Dev Flow.`)
  })

  const cloneWithHiddenLane = async () => {
    const store = seededStore()
    const lanes = store.board(PROJECT_PATH).lanes.map(({ id, name }) => ({ id: `${id}--3f9a1c2e`, name }))
    const clonedState = boardWith([workflow('default', 'Dev Flow'), { ...workflow('hotfix', 'Hotfix'), lanes }])
    api.cloneWorkflow.mockImplementation(async () => ({ ...clonedState, boardPreferences: store.state.boardPreferences }))
    const hiddenLaneId = store.board(PROJECT_PATH).lanes[0].id
    await store.saveBoardPreferences(PROJECT_PATH, (current) => ({ ...current, hiddenLaneIds: [hiddenLaneId] }))
    return { store, hiddenLaneId, cloned: () => store.cloneWorkflow(PROJECT_PATH, ' Hotfix ') }
  }

  it("copies the lanes' display preferences to the clone (#471)", async () => {
    const { store, hiddenLaneId, cloned } = await cloneWithHiddenLane()
    await cloned()
    expect(store.boardPreferences(PROJECT_PATH).hiddenLaneIds).toEqual([hiddenLaneId, `${hiddenLaneId}--3f9a1c2e`])
  })
})
